"use server";

import { revalidatePath } from "next/cache";
import { createClient as createServiceRoleClient } from "@supabase/supabase-js";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { getMyStaffRole } from "@/lib/actions/staff";
import { tErr } from "@/i18n/server";
import { parisDay } from "@/lib/streak";
import { closedBetween } from "@/lib/goals";
import { getMyGoals, type GoalView } from "@/lib/goals-server";
import { loadRecap } from "@/lib/recap-data";
import {
  RECAP_YEAR,
  recapActivityMetadata,
  recapPhase,
  recapYearBounds,
  type RecapPhase,
  type YearRecap,
} from "@/lib/year-recap";

function getServiceRoleSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service role credentials not configured");
  return createServiceRoleClient(url, key);
}

export interface YearRecapAccess {
  year: number;
  phase: RecapPhase;
  /** Ouvert pour tous a partir du 28 decembre ; avant, pour l'equipe seulement. */
  canOpen: boolean;
  /** L'encart de l'accueil : ouvert, dans la periode mise en avant, pas encore vu. */
  showBanner: boolean;
}

/** Ou en est le bilan pour la personne connectee. */
export async function getYearRecapAccess(year: number = RECAP_YEAR): Promise<YearRecapAccess | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  const phase = recapPhase(year);
  // Avant l'ouverture : l'equipe, pour verifier en prod, et le poste de dev.
  const early =
    phase === "before" && (process.env.NODE_ENV === "development" || (await getMyStaffRole()) !== null);
  const canOpen = phase !== "before" || early;
  if (!canOpen || phase === "archived") return { year, phase, canOpen, showBanner: false };

  const supabase = await createClient();
  const { data } = await supabase
    .from("profile_private")
    .select("recap_seen_year")
    .eq("user_id", user.id)
    .maybeSingle();
  const seen = (data?.recap_seen_year ?? 0) >= year;
  return { year, phase, canOpen, showBanner: !seen };
}

export interface YearRecapResult {
  recap: YearRecap;
  displayName: string;
  username: string | null;
  /** Objectifs atteints ou termines dans l'annee. */
  goals: GoalView[];
  /** L'activite du feed existe deja. */
  shared: boolean;
}

/**
 * Le bilan de l'annee de la personne connectee, lu sous RLS (sauf ses
 * badges, lus avec le service role comme le fait lib/badges/sync.ts).
 * `null` si le bilan n'est pas encore ouvert pour elle.
 */
export async function getYearRecap(year: number = RECAP_YEAR): Promise<YearRecapResult | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const access = await getYearRecapAccess(year);
  if (!access?.canOpen) return null;

  const { start, end } = recapYearBounds(year);
  const supabase = await createClient();
  const [{ recap, profile }, sharedRes, goals] = await Promise.all([
    loadRecap(user.id, {
      start,
      end,
      firstDay: `${year}-01-01`,
      lastDay: [`${year}-12-31`, parisDay()].sort()[0],
      year,
    }),
    supabase
      .from("activities")
      .select("id")
      .eq("user_id", user.id)
      .eq("type", "year_recap")
      .eq("metadata->>year", String(year))
      .limit(1),
    getMyGoals(),
  ]);

  return {
    recap,
    displayName: profile?.display_name || profile?.username || "",
    username: profile?.username ?? null,
    goals: closedBetween(goals, `${year}-01-01`, `${year}-12-31`),
    shared: (sharedRes.data ?? []).length > 0,
  };
}


/** Le bilan a ete ouvert : l'encart de l'accueil s'efface. */
export async function markYearRecapSeen(year: number = RECAP_YEAR): Promise<{ success: boolean }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false };
  const admin = getServiceRoleSupabase();
  const { error } = await admin
    .from("profile_private")
    .update({ recap_seen_year: year })
    .eq("user_id", user.id)
    .or(`recap_seen_year.is.null,recap_seen_year.lt.${year}`);
  if (error) {
    console.error("[year-recap] seen:", error);
    return { success: false };
  }
  revalidatePath("/accueil");
  return { success: true };
}

/**
 * Publier le bilan dans le feed des amis, ou le retirer. Sans push : on ne
 * reveille pas ses amis pour un bilan.
 */
export async function setYearRecapShared(
  shared: boolean,
  year: number = RECAP_YEAR
): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from("activities")
    .select("id")
    .eq("user_id", user.id)
    .eq("type", "year_recap")
    .eq("metadata->>year", String(year));
  if (readError) {
    console.error("[year-recap] share read:", readError);
    return { success: false, error: await tErr("activityCreateFailed") };
  }

  if (!shared) {
    if (existing?.length) {
      const { error } = await supabase.from("activities").delete().in("id", existing.map((a) => a.id));
      if (error) {
        console.error("[year-recap] unshare:", error);
        return { success: false, error: await tErr("activityCreateFailed") };
      }
    }
    revalidatePath("/feed");
    return { success: true };
  }

  if (existing?.length) return { success: true };

  const result = await getYearRecap(year);
  if (!result) return { success: false, error: await tErr("activityCreateFailed") };

  const { error } = await supabase.from("activities").insert({
    user_id: user.id,
    type: "year_recap",
    reference_id: null,
    metadata: recapActivityMetadata(result.recap),
  });
  if (error) {
    console.error("[year-recap] share:", error);
    return { success: false, error: await tErr("activityCreateFailed") };
  }
  revalidatePath("/feed");
  return { success: true };
}
