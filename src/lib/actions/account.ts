"use server";

import { createClient as createServiceRoleClient } from "@supabase/supabase-js";
import { tErr } from "@/i18n/server";
import { activeSeatMembers, notifySeatRemoved } from "@/lib/notifications/band-seats";
import { refreshPlan } from "@/lib/plan-sync";
import { getStripeServer } from "@/lib/stripe/server";
import { removeBandRecordingFolder } from "@/lib/storage/band-recording-media";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";

/** Les buckets ou chacun range ses fichiers sous <son id>/. */
const PERSONAL_BUCKETS = ["avatars", "covers", "gear", "forum"];

export interface OwnedBandToHandOver {
  id: string;
  name: string;
  members: { id: string; name: string; hasBandPlan: boolean }[];
}

function admin() {
  return createServiceRoleClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

async function ownedBands(userId: string) {
  const { data, error } = await admin()
    .from("bands")
    .select("id, name, members:band_members(user_id, profile:profiles(username, display_name, plan))")
    .eq("owner_id", userId)
    .order("name");
  if (error) throw error;
  type Member = {
    user_id: string;
    profile: { username: string; display_name: string | null; plan: string } | null;
  };
  return (data ?? []).map((band) => ({
    id: band.id as string,
    name: band.name as string,
    members: (band.members as unknown as Member[])
      .filter((member) => member.user_id !== userId)
      .map((member) => ({
        id: member.user_id,
        name: member.profile?.display_name || member.profile?.username || "",
        hasBandPlan: member.profile?.plan === "band",
      })),
  }));
}

/** Ce qu'il faut regler avant de supprimer son compte. */
export async function getAccountDeletionInfo(): Promise<{
  username: string;
  bands: OwnedBandToHandOver[];
  soloBands: string[];
  hasPosts: boolean;
} | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const db = admin();
  const [{ data: profile }, bands, { count: posts }] = await Promise.all([
    db.from("profiles").select("username").eq("id", user.id).single(),
    ownedBands(user.id),
    db.from("blog_posts").select("id", { count: "exact", head: true }).eq("author_id", user.id),
  ]);
  if (!profile) return null;
  return {
    username: profile.username as string,
    bands: bands.filter((band) => band.members.length > 0),
    soloBands: bands.filter((band) => band.members.length === 0).map((band) => band.name),
    hasPosts: (posts ?? 0) > 0,
  };
}

/** Tous les fichiers d'un dossier, sous-dossiers compris (covers/<moi>/takes/<morceau>/…). */
async function removeFolder(bucket: string, folder: string): Promise<void> {
  const storage = admin().storage.from(bucket);
  const paths: string[] = [];
  const walk = async (prefix: string): Promise<void> => {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await storage.list(prefix, { limit: 1000, offset });
      if (error) throw error;
      for (const entry of data ?? []) {
        // Un dossier n'a pas d'id.
        if (entry.id === null) await walk(`${prefix}/${entry.name}`);
        else paths.push(`${prefix}/${entry.name}`);
      }
      if (!data || data.length < 1000) return;
    }
  };
  await walk(folder);
  for (let index = 0; index < paths.length; index += 500) {
    const { error } = await storage.remove(paths.slice(index, index + 500));
    if (error) throw error;
  }
}

/**
 * Supprime le compte connecte, tout de suite et sans retour.
 *
 * L'abonnement d'abord : si Stripe ne repond pas, on ne supprime rien, sinon
 * la personne serait debitee sans compte pour resilier. Puis la base, d'un
 * bloc (`delete_account`), et enfin les fichiers.
 */
export async function deleteMyAccount(input: {
  username: string;
  /** Le repreneur de chaque groupe qui a d'autres membres. */
  transfers: Record<string, string>;
}): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const db = admin();
  let bands: Awaited<ReturnType<typeof ownedBands>>;
  let seatMembers: string[];
  try {
    const info = await getAccountDeletionInfo();
    if (!info) return { success: false, error: await tErr("accountDeleteFailed") };
    if (input.username.trim() !== info.username) {
      return { success: false, error: await tErr("accountUsernameMismatch") };
    }
    if (info.hasPosts) return { success: false, error: await tErr("accountHasPosts") };
    const missing = info.bands.some(
      (band) => !band.members.some((member) => member.id === input.transfers[band.id])
    );
    if (missing) return { success: false, error: await tErr("accountBandTransfer") };
    [bands, seatMembers] = await Promise.all([ownedBands(user.id), activeSeatMembers(user.id)]);
  } catch (error) {
    console.error("Error preparing account deletion:", error);
    return { success: false, error: await tErr("accountDeleteFailed") };
  }

  try {
    const { data: billing, error } = await db
      .from("profile_private")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (billing?.stripe_customer_id) {
      const stripe = getStripeServer();
      // Sans `status`, Stripe rend tout ce qui n'est pas deja annule.
      const { data: subscriptions } = await stripe.subscriptions.list({
        customer: billing.stripe_customer_id as string,
        limit: 20,
      });
      for (const subscription of subscriptions) {
        if (subscription.status !== "incomplete_expired") await stripe.subscriptions.cancel(subscription.id);
      }
      // Une page de paiement restee ouverte ne doit pas relancer un abonnement.
      const { data: open } = await stripe.checkout.sessions.list({
        customer: billing.stripe_customer_id as string,
        status: "open",
        limit: 10,
      });
      await Promise.all(open.map((session) => stripe.checkout.sessions.expire(session.id)));
    }
  } catch (error) {
    console.error("Error cancelling subscription before account deletion:", error);
    return { success: false, error: await tErr("accountStripeFailed") };
  }

  const { error } = await db.rpc("delete_account", { p_user: user.id, p_transfers: input.transfers });
  if (error) {
    console.error("Error deleting account:", error);
    if (error.message.includes("account_band_transfer")) {
      return { success: false, error: await tErr("accountBandTransfer") };
    }
    return { success: false, error: await tErr("accountDeleteFailed") };
  }

  // Le compte n'existe plus : un fichier recalcitrant se note, il n'arrete rien.
  const cleanups = await Promise.allSettled([
    ...PERSONAL_BUCKETS.map((bucket) => removeFolder(bucket, user.id)),
    ...bands.filter((band) => band.members.length === 0).map((band) => removeBandRecordingFolder(band.id)),
    ...seatMembers.map(async (memberId) => {
      await refreshPlan(memberId);
      await notifySeatRemoved(memberId, user.id);
    }),
  ]);
  for (const cleanup of cleanups) {
    if (cleanup.status === "rejected") console.error(`Error cleaning up account ${user.id}:`, cleanup.reason);
  }

  // Efface les cookies de session ; le compte est deja parti cote serveur.
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  return { success: true };
}
