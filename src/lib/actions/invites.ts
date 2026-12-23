"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { tErr } from "@/i18n/server";
import { syncBadges } from "@/lib/badges/sync";
import { siteUrl } from "@/lib/blog/categories";
import { invitePath, toInviteToken, type Invite, type InviteLink, type InviteStatus } from "@/lib/invites";
import { profileHref } from "@/lib/navigation";
import { sendPushNotification } from "@/lib/notifications";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { countUsage } from "@/lib/usage-server";
import { createActivity } from "./activities";

type LinkResult = { success: true; link: InviteLink | null } | { success: false; error: string };

function toLink(token: string, expiresAt: string | null): InviteLink {
  return { url: `${siteUrl()}${invitePath(token)}`, expiresAt };
}

/** Le lien du groupe, s'il y en a un encore valable (titulaire et admins : RLS). */
export async function getBandInviteLink(bandId: string): Promise<LinkResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("band_invite_links")
    .select("token, expires_at")
    .eq("band_id", bandId)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) return { success: false, error: await tErr("createFailed") };
  return { success: true, link: data ? toLink(data.token, data.expires_at) : null };
}

/** Creer le lien du groupe, ou le remplacer : l'ancien est coupe. */
export async function renewBandInviteLink(bandId: string): Promise<LinkResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("renew_band_invite_link", { p_band_id: bandId }).single<{
    link_token: string;
    link_expires_at: string;
  }>();
  if (error || !data) {
    console.error("Error renewing band invite link:", error);
    return { success: false, error: await tErr("forbidden") };
  }
  return { success: true, link: toLink(data.link_token, data.link_expires_at) };
}

export async function deleteBandInviteLink(bandId: string): Promise<LinkResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_band_invite_link", { p_band_id: bandId });
  if (error) {
    console.error("Error deleting band invite link:", error);
    return { success: false, error: await tErr("forbidden") };
  }
  return { success: true, link: null };
}

/** Mon lien d'ami, s'il existe deja. */
export async function getFriendInviteLink(): Promise<LinkResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("friend_invite_links")
    .select("token")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return { success: false, error: await tErr("createFailed") };
  return { success: true, link: data ? toLink(data.token, null) : null };
}

export async function renewFriendInviteLink(): Promise<LinkResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("renew_friend_invite_link");
  if (error || !data) {
    console.error("Error renewing friend invite link:", error);
    return { success: false, error: await tErr("createFailed") };
  }
  return { success: true, link: toLink(data as string, null) };
}

/** Ce que montre la page d'un lien, avec ou sans compte. NULL : il ne marche pas. */
export async function getInvite(token: string): Promise<Invite | null> {
  if (!toInviteToken(token)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_invite", { p_token: token });
  if (error) {
    console.error("Error reading invite:", error);
    return null;
  }
  return (data as Invite | null) ?? null;
}

/** Rejoindre le groupe, ou devenir amis. Les limites sont tenues par la base. */
export async function acceptInvite(
  token: string
): Promise<{ success: true; href: string } | { success: false; status: InviteStatus | null }> {
  const user = await getAuthenticatedUser();
  if (!user || !toInviteToken(token)) return { success: false, status: null };
  const supabase = await createClient();
  const [{ data, error }, { data: me }] = await Promise.all([
    supabase.rpc("accept_invite", { p_token: token }),
    supabase.from("profiles").select("username, display_name").eq("id", user.id).single(),
  ]);
  if (error || !data) {
    console.error("Error accepting invite:", error);
    return { success: false, status: null };
  }
  const result = data as { status: InviteStatus | "joined"; kind?: string; band_id?: string; inviter_id?: string };
  if (result.status !== "joined") {
    if (result.status === "my_limit") countUsage("limit", "friends");
    return { success: false, status: result.status };
  }
  const myName = me?.display_name || me?.username || null;

  if (result.kind === "band" && result.band_id) {
    const bandId = result.band_id;
    const [{ data: band }, { data: admins }] = await Promise.all([
      supabase.from("bands").select("name").eq("id", bandId).single(),
      supabase.from("band_members").select("user_id").eq("band_id", bandId).in("role", ["owner", "admin"]),
    ]);
    const bandName = band?.name ?? "";
    await createActivity({ type: "band_joined", reference_id: bandId, metadata: { band_name: bandName } });
    after(() =>
      Promise.all(
        (admins ?? []).map((admin) =>
          sendPushNotification(
            admin.user_id,
            (t) => ({
              title: t("inviteBandJoined.title"),
              body: t("inviteBandJoined.body", { name: myName ?? t("someone"), band: bandName }),
              data: { url: `/commu/groupes/${bandId}` },
            }),
            "band_joined"
          )
        )
      )
    );
    revalidatePath("/setlists");
    revalidatePath("/commu/groupes");
    return { success: true, href: `/commu/groupes/${bandId}` };
  }

  const inviterId = result.inviter_id as string;
  const { data: inviter } = await supabase.from("profiles").select("username").eq("id", inviterId).single();
  await createActivity({
    type: "friend_added",
    reference_id: inviterId,
    metadata: { friend_username: inviter?.username ?? "" },
  });
  after(() =>
    sendPushNotification(
      inviterId,
      (t) => ({
        title: t("inviteFriendJoined.title"),
        body: t("inviteFriendJoined.body", { name: myName ?? t("someone") }),
        data: { url: me?.username ? profileHref(me.username) : "/commu/amis" },
      }),
      "friend_accepted"
    )
  );
  revalidatePath("/friends");
  revalidatePath("/commu/amis");
  revalidatePath("/feed");
  await syncBadges();
  return { success: true, href: inviter?.username ? profileHref(inviter.username) : "/commu/amis" };
}
