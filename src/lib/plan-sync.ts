import { createClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { getPlanFromPriceId } from "@/lib/stripe/config";
import { getStripeServer } from "@/lib/stripe/server";
import { activeSeatMembers, notifySeatRemoved } from "@/lib/notifications/band-seats";
import type { UserPlan } from "@/types";

/**
 * Le plan d'un compte, d'ou qu'il vienne : une place Band, un abonnement
 * Stripe ou un plan offert (`plan_grants`). Le plus haut gagne, et
 * `profiles.plan` en garde le resultat. Serveur seulement (service role).
 */

const RANK: Record<UserPlan, number> = { free: 0, pro: 1, band: 2 };

/**
 * Les statuts qui ouvrent le plan paye. `past_due` en fait partie : Stripe
 * relance encore le paiement. Une fois les relances epuisees, l'abonnement
 * passe a `unpaid` ou `canceled` et le plan tombe ; un premier paiement jamais
 * abouti (`incomplete`) n'ouvre rien.
 */
const ENTITLED: Stripe.Subscription.Status[] = ["active", "trialing", "past_due"];

function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

export function isEntitled(subscription: Stripe.Subscription | null): boolean {
  return subscription !== null && ENTITLED.includes(subscription.status);
}

export function paidPlanOf(subscription: Stripe.Subscription | null): UserPlan {
  if (!subscription || !isEntitled(subscription)) return "free";
  return getPlanFromPriceId(subscription.items.data[0]?.price.id ?? "");
}

/** L'abonnement qui compte pour un client : celui qui ouvre un plan, sinon le dernier cree. */
export async function currentSubscription(customerId: string): Promise<Stripe.Subscription | null> {
  const { data } = await getStripeServer().subscriptions.list({ customer: customerId, status: "all", limit: 20 });
  return data.find(isEntitled) ?? data[0] ?? null;
}

async function customerOf(userId: string): Promise<string | null> {
  const { data, error } = await admin()
    .from("profile_private")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data?.stripe_customer_id as string | null | undefined) ?? null;
}

/** Le plan auquel la personne a droit, son abonnement etant deja connu. */
async function entitledPlan(userId: string, paid: UserPlan): Promise<UserPlan> {
  const db = admin();
  const [seat, granted] = await Promise.all([
    db
      .from("band_plan_seats")
      .select("id", { count: "exact", head: true })
      .eq("member_id", userId)
      .eq("status", "active"),
    db.rpc("granted_plan", { p_user: userId }),
  ]);
  if (seat.error) throw seat.error;
  if (granted.error) throw granted.error;
  if ((seat.count ?? 0) > 0) return "band";
  const offered = (granted.data as UserPlan | null) ?? "free";
  return RANK[offered] > RANK[paid] ? offered : paid;
}

/**
 * Ecrit le plan. Un titulaire qui quitte le Band : un trigger reprend ses
 * places, on relit donc avant qui les occupait, pour leur rendre leur propre
 * plan et les prevenir.
 */
async function writePlan(userId: string, plan: UserPlan): Promise<void> {
  const members = plan === "band" ? [] : await activeSeatMembers(userId);
  const { error } = await admin().from("profiles").update({ plan }).eq("id", userId);
  if (error) throw error;
  await Promise.all(
    members.map(async (memberId) => {
      await refreshPlan(memberId).catch((err) => console.error("Error restoring seat member plan:", err));
      await notifySeatRemoved(memberId, userId);
    })
  );
}

/** Recalcule le plan d'un compte (offre terminee, place rendue). */
export async function refreshPlan(userId: string): Promise<UserPlan> {
  const customerId = await customerOf(userId);
  const paid = customerId ? paidPlanOf(await currentSubscription(customerId)) : "free";
  const plan = await entitledPlan(userId, paid);
  await writePlan(userId, plan);
  return plan;
}

/**
 * Recopie l'etat Stripe d'un client. On relit l'abonnement plutot que de
 * croire l'evenement : Stripe ne garantit pas leur ordre, et la fin d'un ancien
 * abonnement ne doit pas couper le nouveau.
 */
export async function syncSubscription(userId: string, customerId: string): Promise<void> {
  const subscription = await currentSubscription(customerId);
  const ended =
    !subscription || subscription.status === "canceled" || subscription.status === "incomplete_expired";
  const periodEnd = subscription?.items.data[0]?.current_period_end;

  const { error } = await admin()
    .from("profile_private")
    .upsert(
      {
        user_id: userId,
        stripe_subscription_id: ended ? null : subscription.id,
        subscription_status: subscription?.status ?? "canceled",
        subscription_period_end: ended || !periodEnd ? null : new Date(periodEnd * 1000).toISOString(),
      },
      { onConflict: "user_id" }
    );
  if (error) throw error;

  await writePlan(userId, await entitledPlan(userId, paidPlanOf(subscription)));
}
