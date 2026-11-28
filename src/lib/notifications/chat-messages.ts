import { createClient as createServiceRoleClient } from "@supabase/supabase-js";
import { sendPushNotificationToMultipleUsers } from "./send-push";

/**
 * Les push des chats : un par message, sauf pour qui l'a ecrit.
 *
 * - Chat general et fil d'une repete : les membres du groupe qui n'ont pas
 *   coupe « Notifications du chat » pour ce groupe (`band_members.chat_notifications`).
 * - Chat d'une jam : les participants encore dans la jam (`is_active`).
 *
 * Le tag est celui du fil : les notifications d'une meme conversation se
 * remplacent au lieu de s'empiler, et chacune sonne (`renotify`).
 * Lu hors RLS : les reglages des autres membres ne se lisent pas sous RLS.
 */

function admin() {
  return createServiceRoleClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

type Db = ReturnType<typeof admin>;

/** Assez pour lire le debut du message sur l'ecran verrouille. */
const PREVIEW_LENGTH = 140;

function preview(content: string): string {
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH - 1)}…` : flat;
}

async function authorName(db: Db, userId: string): Promise<string | null> {
  const { data } = await db.from("profiles").select("username, display_name").eq("id", userId).maybeSingle();
  return data?.display_name || data?.username || null;
}

export function bandChatTag(bandId: string, rehearsalId: string | null): string {
  return rehearsalId ? `band-chat-${bandId}-${rehearsalId}` : `band-chat-${bandId}`;
}

export function jamChatTag(sessionId: string): string {
  return `jam-chat-${sessionId}`;
}

export async function notifyBandMessage(messageId: string): Promise<void> {
  const db = admin();
  const { data: message } = await db
    .from("band_messages")
    .select("id, band_id, rehearsal_id, user_id, content")
    .eq("id", messageId)
    .maybeSingle();
  if (!message) return;

  const bandId = message.band_id as string;
  const rehearsalId = (message.rehearsal_id as string | null) ?? null;
  const senderId = message.user_id as string;

  const [{ data: members }, { data: band }, { data: rehearsal }, name] = await Promise.all([
    db
      .from("band_members")
      .select("user_id")
      .eq("band_id", bandId)
      .eq("chat_notifications", true)
      .neq("user_id", senderId),
    db.from("bands").select("name").eq("id", bandId).maybeSingle(),
    rehearsalId
      ? db.from("rehearsals").select("title").eq("id", rehearsalId).maybeSingle()
      : Promise.resolve({ data: null }),
    authorName(db, senderId),
  ]);

  const recipients = (members ?? []).map((member) => member.user_id as string);
  if (recipients.length === 0) return;

  const bandName = (band?.name as string | undefined) ?? "";
  const rehearsalTitle = (rehearsal?.title as string | undefined) ?? null;
  const text = preview(message.content as string);

  await sendPushNotificationToMultipleUsers(
    recipients.map((userId) => ({
      userId,
      notificationType: "band_message" as const,
      payload: (t) => ({
        title: rehearsalTitle
          ? t("bandMessage.rehearsalTitle", { band: bandName, title: rehearsalTitle })
          : t("bandMessage.title", { band: bandName }),
        body: t("bandMessage.body", { name: name ?? t("someMember"), message: text }),
        tag: bandChatTag(bandId, rehearsalId),
        renotify: true,
        data: {
          url: rehearsalId
            ? `/setlists/rehearsals/${rehearsalId}?onglet=chat`
            : `/commu/groupes/${bandId}?chat=1`,
        },
      }),
    }))
  );
}

export async function notifyJamMessage(messageId: string): Promise<void> {
  const db = admin();
  const { data: message } = await db
    .from("jam_session_messages")
    .select("id, session_id, user_id, content")
    .eq("id", messageId)
    .maybeSingle();
  if (!message) return;

  const sessionId = message.session_id as string;
  const senderId = message.user_id as string;

  const [{ data: participants }, { data: session }, name] = await Promise.all([
    db
      .from("jam_session_participants")
      .select("user_id")
      .eq("session_id", sessionId)
      .eq("is_active", true)
      .neq("user_id", senderId),
    db.from("jam_sessions").select("status, band:bands(name)").eq("id", sessionId).maybeSingle(),
    authorName(db, senderId),
  ]);
  if (!session || session.status === "ended") return;

  const recipients = (participants ?? []).map((participant) => participant.user_id as string);
  if (recipients.length === 0) return;

  const band = session.band as { name?: string } | { name?: string }[] | null;
  const bandName = (Array.isArray(band) ? band[0]?.name : band?.name) ?? "";
  const text = preview(message.content as string);
  const url = `/jam/${sessionId}`;

  await sendPushNotificationToMultipleUsers(
    recipients.map((userId) => ({
      userId,
      notificationType: "jam_message" as const,
      payload: (t) => ({
        title: t("jamMessage.title", { band: bandName }),
        body: t("bandMessage.body", { name: name ?? t("someMember"), message: text }),
        tag: jamChatTag(sessionId),
        renotify: true,
        // Rien a l'ecran pour qui regarde deja la jam : le compteur du chat suffit.
        data: { url, quietWhenVisible: url },
      }),
    }))
  );
}
