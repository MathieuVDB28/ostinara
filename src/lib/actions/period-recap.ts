"use server";

import { revalidatePath } from "next/cache";
import { createClient as createServiceRoleClient } from "@supabase/supabase-js";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import { closedBetween } from "@/lib/goals";
import { getMyGoals } from "@/lib/goals-server";
import { loadRecap } from "@/lib/recap-data";
import { parisDay, shiftDay } from "@/lib/streak";
import {
  isFeatured,
  isReady,
  isValidKey,
  latestKey,
  parisMidnight,
  periodDays,
  periodSongs,
  previousKey,
  type PeriodKind,
  type PeriodRecapResult,
} from "@/lib/period-recap";

function getServiceRoleSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service role credentials not configured");
  return createServiceRoleClient(url, key);
}

const isDev = () => process.env.NODE_ENV === "development";

/** Minutes et sessions d'une periode, pour la comparaison. */
async function periodTotals(userId: string, first: string, last: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("practice_sessions")
    .select("id, session_group_id, duration_minutes")
    .eq("user_id", userId)
    .gte("practiced_at", parisMidnight(first))
    .lt("practiced_at", parisMidnight(shiftDay(last, 1)))
    .limit(5000);
  const rows = data ?? [];
  return {
    minutes: rows.reduce((s, r) => s + (r.duration_minutes as number), 0),
    sessions: new Set(rows.map((r) => (r.session_group_id as string | null) ?? (r.id as string))).size,
  };
}

export type PeriodRecapResponse =
  | { status: "ok"; result: PeriodRecapResult }
  | { status: "locked" }
  | { status: "notFound" };

/**
 * Le bilan d'une semaine (cle = lundi) ou d'un mois (YYYY-MM) de la
 * personne connectee. Le mois est reserve a Pro et Band : `locked` sinon.
 */
export async function getPeriodRecap(kind: PeriodKind, key: string): Promise<PeriodRecapResponse> {
  const user = await getAuthenticatedUser();
  if (!user || !isValidKey(kind, key)) return { status: "notFound" };
  if (!isReady(kind, key) && !isDev()) return { status: "notFound" };
  if (kind === "month" && !(await requirePaidPlan()).allowed) return { status: "locked" };

  const { first, last } = periodDays(kind, key);
  const prev = periodDays(kind, previousKey(kind, key));
  const [loaded, previous, primaryInstrument, goals] = await Promise.all([
    loadRecap(user.id, {
      start: parisMidnight(first),
      end: parisMidnight(shiftDay(last, 1)),
      firstDay: first,
      lastDay: [last, parisDay()].sort()[0],
      year: Number(first.slice(0, 4)),
    }),
    periodTotals(user.id, prev.first, prev.last),
    getMyPrimaryInstrument(),
    kind === "month" ? getMyGoals() : [],
  ]);

  return {
    status: "ok",
    result: {
      kind,
      key,
      first,
      last,
      recap: loaded.recap,
      previous,
      songs: periodSongs(loaded.sessions, loaded.songs),
      goals: closedBetween(goals, first, last),
      primaryInstrument,
    },
  };
}

/** Le bilan a ete ouvert : l'encart de l'accueil s'efface. */
export async function markPeriodRecapSeen(kind: PeriodKind, key: string): Promise<void> {
  const user = await getAuthenticatedUser();
  if (!user || !isValidKey(kind, key)) return;
  const column = kind === "week" ? "recap_seen_week" : "recap_seen_month";
  const { error } = await getServiceRoleSupabase()
    .from("profile_private")
    .update({ [column]: key })
    .eq("user_id", user.id)
    .or(`${column}.is.null,${column}.lt.${key}`);
  if (error) console.error("[period-recap] seen:", error);
  revalidatePath("/accueil");
}

/**
 * L'encart de l'accueil : le bilan du mois (Pro / Band) s'il attend d'etre
 * ouvert, sinon celui de la semaine. Seulement si l'on a joue sur la periode.
 */
export async function getPeriodRecapBanner(): Promise<{ kind: PeriodKind; key: string; minutes: number } | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data: seen } = await supabase
    .from("profile_private")
    .select("recap_seen_week, recap_seen_month")
    .eq("user_id", user.id)
    .maybeSingle();

  const candidates: { kind: PeriodKind; key: string }[] = [];
  const month = latestKey("month");
  if (isFeatured("month", month) && (seen?.recap_seen_month ?? "") < month && (await requirePaidPlan()).allowed) {
    candidates.push({ kind: "month", key: month });
  }
  const week = latestKey("week");
  if (isFeatured("week", week) && ((seen?.recap_seen_week as string | null) ?? "") < week) {
    candidates.push({ kind: "week", key: week });
  }

  for (const candidate of candidates) {
    const { first, last } = periodDays(candidate.kind, candidate.key);
    const totals = await periodTotals(user.id, first, last);
    if (totals.minutes > 0) return { ...candidate, minutes: totals.minutes };
  }
  return null;
}
