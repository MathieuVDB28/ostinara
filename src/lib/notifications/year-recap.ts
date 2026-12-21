import type { SupabaseClient } from "@supabase/supabase-js";
import { sendPushNotification } from "@/lib/notifications";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { parisDay } from "@/lib/streak";
import { RECAP_YEAR, recapPhase, recapYearBounds } from "@/lib/year-recap";

/**
 * « Ton annee en musique est prete » : une fois, le jour ou le bilan
 * s'ouvre (ou au premier passage du cron ensuite, pendant la periode mise
 * en avant).
 *
 * Seulement a qui a joue dans l'annee, est abonne aux notifications et n'a
 * pas coupe « Rappels de pratique ». `profile_private.recap_notified_year`
 * est pose avant l'envoi : un cron relance ne renvoie rien.
 */
export async function sendYearRecapPushes(
  admin: SupabaseClient,
  now: Date = new Date(),
  year: number = RECAP_YEAR
): Promise<number> {
  if (recapPhase(year, parisDay(now)) !== "featured") return 0;

  const subscriptions = await fetchAllRows<{ user_id: string }>((from, to) =>
    admin.from("push_subscriptions").select("user_id").order("id").range(from, to)
  );
  const subscribed = [...new Set(subscriptions.map((s) => s.user_id))];
  if (subscribed.length === 0) return 0;

  const pending = await fetchAllRows<{ user_id: string }>((from, to) =>
    admin
      .from("profile_private")
      .select("user_id")
      .in("user_id", subscribed)
      .eq("practice_reminders", true)
      .or(`recap_notified_year.is.null,recap_notified_year.lt.${year}`)
      .order("user_id")
      .range(from, to)
  );
  if (pending.length === 0) return 0;

  // Qui a joue dans l'annee : sans session, pas de bilan a annoncer.
  const { start, end } = recapYearBounds(year);
  const played = new Set<string>();
  for (let i = 0; i < pending.length; i += 200) {
    const ids = pending.slice(i, i + 200).map((p) => p.user_id);
    const rows = await fetchAllRows<{ id: string; user_id: string }>((from, to) =>
      admin
        .from("practice_sessions")
        .select("id, user_id")
        .in("user_id", ids)
        .gte("practiced_at", start)
        .lt("practiced_at", end)
        .order("id")
        .range(from, to)
    );
    for (const row of rows) played.add(row.user_id);
  }
  const targets = pending.map((p) => p.user_id).filter((id) => played.has(id));
  if (targets.length === 0) return 0;

  // On reserve avant d'envoyer : seules les lignes vraiment basculees partent.
  const claimed: { user_id: string }[] = [];
  for (let i = 0; i < targets.length; i += 200) {
    const { data, error } = await admin
      .from("profile_private")
      .update({ recap_notified_year: year })
      .in("user_id", targets.slice(i, i + 200))
      .or(`recap_notified_year.is.null,recap_notified_year.lt.${year}`)
      .select("user_id");
    if (error) {
      console.error("[year-recap] claim:", error);
      continue;
    }
    claimed.push(...((data ?? []) as { user_id: string }[]));
  }

  let sent = 0;
  for (const { user_id } of claimed) {
    try {
      await sendPushNotification(
        user_id,
        (t) => ({
          title: t("yearRecap.title", { year }),
          body: t("yearRecap.body"),
          tag: `year-recap-${year}`,
          data: { url: `/bilan/${year}` },
        }),
        "year_recap"
      );
      sent += 1;
    } catch (sendError) {
      console.error("[year-recap] push:", sendError);
    }
  }
  return sent;
}
