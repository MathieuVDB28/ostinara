"use server";

import { tErr } from "@/i18n/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { getMyPlanGrant } from "@/lib/plan-grants";
import type { PlanGrant, UserPlan } from "@/types";

export async function requirePaidPlan(): Promise<{ allowed: boolean; plan: UserPlan; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { allowed: false, plan: "free", error: await tErr("notAuthenticated") };
  }

  const { data } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .single();

  const plan = (data?.plan || "free") as UserPlan;
  if (plan === "free") {
    return { allowed: false, plan, error: await tErr("proOnly") };
  }

  return { allowed: true, plan };
}

/** Le plan offert en cours, pour la page d'abonnement (composant client). */
export async function getPlanGrant(): Promise<PlanGrant | null> {
  return (await getAuthenticatedUser()) ? getMyPlanGrant() : null;
}
