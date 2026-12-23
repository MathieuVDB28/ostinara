import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { sendPushNotification } from "@/lib/notifications";
import { refreshPlan } from "@/lib/plan-sync";
import { PLANS } from "@/lib/stripe/config";
import type { PlanGrant, UserPlan } from "@/types";

/** Rappel avant la fin d'un plan offert. */
export const GRANT_REMINDER_DAYS = 7;

const SUBSCRIPTION_URL = "/account/subscription";
const RANK: Record<UserPlan, number> = { free: 0, pro: 1, band: 2 };

/** Le plan offert en cours du compte connecte, lu sous RLS. */
export async function getMyPlanGrant(): Promise<PlanGrant | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plan_grants")
    .select("plan, starts_at, ends_at")
    .is("ended_at", null)
    .gt("ends_at", new Date().toISOString())
    .order("ends_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) console.error("Error reading plan grant:", error);
  return (data as PlanGrant | null) ?? null;
}

/**
 * Prend l'offre de lancement si le compte y a droit (email de la liste
 * d'attente, 200 premiers). Sans effet la fois d'apres.
 */
export async function claimLaunchOffer(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("claim_launch_offer");
  if (error) {
    console.error("Error claiming launch offer:", error);
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}

/** Cron du jour : previent 7 jours avant la fin, puis rend son plan a chacun. */
export async function processPlanGrants(admin: SupabaseClient, now: Date = new Date()): Promise<void> {
  const nowIso = now.toISOString();

  const { data: ended, error: endedError } = await admin
    .from("plan_grants")
    .select("id, user_id, plan")
    .is("ended_at", null)
    .lte("ends_at", nowIso);
  if (endedError) throw endedError;

  for (const grant of ended ?? []) {
    try {
      // Le plan d'abord : si Stripe ne repond pas, on reessaie demain.
      const plan = await refreshPlan(grant.user_id as string);
      await admin.from("plan_grants").update({ ended_at: nowIso }).eq("id", grant.id);
      if (RANK[plan] >= RANK[grant.plan as UserPlan]) continue;
      await sendPushNotification(
        grant.user_id as string,
        (t) => ({
          title: t("planGrant.endedTitle"),
          body: t("planGrant.endedBody", { plan: PLANS[grant.plan as UserPlan].name }),
          data: { url: SUBSCRIPTION_URL },
        }),
        "plan_grant_ended"
      );
    } catch (error) {
      console.error("[plan-grants] end:", error);
    }
  }

  // Reserve avant d'envoyer : un cron relance ne renvoie rien.
  const limit = new Date(now.getTime() + GRANT_REMINDER_DAYS * 86_400_000).toISOString();
  const { data: due, error: dueError } = await admin
    .from("plan_grants")
    .update({ reminded_at: nowIso })
    .is("ended_at", null)
    .is("reminded_at", null)
    .gt("ends_at", nowIso)
    .lte("ends_at", limit)
    .select("user_id, plan, ends_at");
  if (dueError) throw dueError;
  if (!due?.length) return;

  // Deja abonne pour la suite : rien a rappeler.
  const { data: subscribed } = await admin
    .from("profile_private")
    .select("user_id")
    .in("user_id", due.map((grant) => grant.user_id))
    .in("subscription_status", ["active", "trialing"]);
  const paying = new Set((subscribed ?? []).map((row) => row.user_id as string));

  await Promise.all(
    due
      .filter((grant) => !paying.has(grant.user_id as string))
      .map((grant) =>
        sendPushNotification(
          grant.user_id as string,
          (t, locale) => ({
            title: t("planGrant.reminderTitle", { plan: PLANS[grant.plan as UserPlan].name }),
            body: t("planGrant.reminderBody", {
              date: new Date(grant.ends_at as string).toLocaleDateString(locale === "en" ? "en-US" : "fr-FR", {
                day: "numeric",
                month: "long",
                timeZone: "Europe/Paris",
              }),
            }),
            data: { url: SUBSCRIPTION_URL },
          }),
          "plan_grant_reminder"
        ).catch((error) => console.error("[plan-grants] reminder:", error))
      )
  );
}
