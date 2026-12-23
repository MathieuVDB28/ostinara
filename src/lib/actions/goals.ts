"use server";

import { revalidatePath } from "next/cache";
import { tErr } from "@/i18n/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getMyGoals, loadGoalJournal } from "@/lib/goals-server";
import { GOAL_KINDS, addMonth, hasInstrumentChoice, isSingleKind, isTempoKind, isValidDay, measureGoal, needsSong, type MeasuredGoal } from "@/lib/goals";
import { parisDay } from "@/lib/streak";
import type { Goal, GoalActivityMetadata, GoalKind, GoalPeriodKind, Instrument } from "@/types";
import { limitReached } from "@/lib/usage-server";

/*
 * Creer, modifier, terminer et supprimer ses objectifs. La base tient les
 * memes limites (check_goal, migration 20261212) ; ici, les messages.
 */

export interface GoalInput {
  kind: GoalKind;
  target: number;
  title?: string;
  instrument?: Instrument | null;
  songId?: string | null;
  exerciseId?: string | null;
  periodKind: GoalPeriodKind;
  start: string;
  end: string;
}

type GoalResult = { success: boolean; id?: string; error?: string };

function refresh(id?: string) {
  revalidatePath("/jouer/objectifs");
  if (id) revalidatePath(`/jouer/objectifs/${id}`);
  revalidatePath("/accueil");
}

async function failure(error: { code?: string; message?: string }, fallback: "createFailed" | "updateFailed"): Promise<GoalResult> {
  if (error.message?.includes("goal_limit")) return limitReached(await tErr("goalLimit"), "goals");
  if (error.message?.includes("goal_pro")) return { success: false, error: await tErr("proOnly") };
  if (error.code === "22023" || error.code === "23514") return { success: false, error: await tErr("goalInvalid") };
  console.error("Error saving goal:", error);
  return { success: false, error: await tErr(fallback) };
}

function toMeasured(input: GoalInput): MeasuredGoal {
  return {
    kind: input.kind,
    target_value: isSingleKind(input.kind) ? 1 : input.target,
    instrument: hasInstrumentChoice(input.kind) || needsSong(input.kind) ? input.instrument ?? null : null,
    song_id: needsSong(input.kind) ? input.songId ?? null : null,
    exercise_id: input.kind === "exercise_tempo" ? input.exerciseId ?? null : null,
    start_date: input.start,
    end_date: input.end,
    baseline_value: null,
  };
}

function isValid(input: GoalInput): boolean {
  const { kind, target, start, end } = input;
  if (!GOAL_KINDS.includes(kind) || !["month", "quarter", "year", "custom"].includes(input.periodKind)) return false;
  if (!isValidDay(start) || !isValidDay(end) || end < start || end < parisDay()) return false;
  if (kind === "free") return Boolean(input.title?.trim());
  if (needsSong(kind) && (!input.songId || !input.instrument)) return false;
  if (kind === "exercise_tempo" && !input.exerciseId) return false;
  if (isSingleKind(kind)) return true;
  if (!Number.isInteger(target) || target < 1 || target > 1_000_000) return false;
  return !isTempoKind(kind) || (target >= 20 && target <= 300);
}

/** Ce que l'app compte deja pour cet objectif, pour le formulaire. */
export async function previewGoal(input: GoalInput): Promise<{ current: number; done: boolean } | null> {
  if (!GOAL_KINDS.includes(input.kind) || !isValidDay(input.start) || !isValidDay(input.end)) return null;
  if (input.kind === "free") return { current: 0, done: false };
  const goal = { ...toMeasured(input), target_value: 1_000_000 };
  const journal = await loadGoalJournal([goal]);
  if (!journal) return null;
  const mastered = goal.kind === "song" && journal.parts.get(`${goal.song_id}:${goal.instrument}`)?.mastered === true;
  return { current: measureGoal(goal, journal).current, done: mastered };
}

/** Un objectif deja atteint n'en est pas un. Renvoie aussi le tempo de depart. */
async function checkMeasure(goal: MeasuredGoal): Promise<{ error?: string; baseline: number | null }> {
  if (goal.kind === "free") return { baseline: null };
  const journal = await loadGoalJournal([goal]);
  if (!journal) return { error: await tErr("notAuthenticated"), baseline: null };
  if (goal.kind === "song") {
    const mastered = journal.parts.get(`${goal.song_id}:${goal.instrument}`)?.mastered;
    return mastered ? { error: await tErr("goalAlreadyMastered"), baseline: null } : { baseline: null };
  }
  const { current } = measureGoal(goal, journal);
  if (current >= goal.target_value) return { error: await tErr("goalAlreadyReached"), baseline: null };
  return { baseline: isTempoKind(goal.kind) && current > 0 ? current : null };
}

export async function createGoal(input: GoalInput): Promise<GoalResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  if (!isValid(input)) return { success: false, error: await tErr("goalInvalid") };
  if (isTempoKind(input.kind)) {
    const plan = await requirePaidPlan();
    if (!plan.allowed) return { success: false, error: plan.error };
  }

  const goal = toMeasured(input);
  const supabase = await createClient();
  if (isTempoKind(goal.kind)) {
    // Un seul objectif de tempo ouvert par morceau et instrument : la fiche n'en montre qu'un.
    let open = supabase.from("goals").select("id").eq("user_id", user.id).eq("kind", goal.kind).is("reached_at", null).gte("end_date", parisDay());
    open = goal.kind === "tempo" ? open.eq("song_id", goal.song_id!).eq("instrument", goal.instrument!) : open.eq("exercise_id", goal.exercise_id!);
    const { data } = await open.limit(1);
    if (data && data.length > 0) return { success: false, error: await tErr("goalTempoExists") };
  }

  const check = await checkMeasure(goal);
  if (check.error) return { success: false, error: check.error };

  const { data, error } = await supabase
    .from("goals")
    .insert({
      ...goal,
      user_id: user.id,
      baseline_value: check.baseline,
      title: goal.kind === "free" ? input.title!.trim().slice(0, 80) : null,
      period_kind: input.periodKind,
    })
    .select("id")
    .single();
  if (error) return failure(error, "createFailed");
  refresh();
  return { success: true, id: data.id };
}

/** Change la cible, la periode, l'instrument ou le titre ; jamais ce que l'on mesure. */
export async function updateGoal(
  id: string,
  changes: Partial<Pick<GoalInput, "target" | "title" | "instrument" | "periodKind" | "start" | "end">>
): Promise<GoalResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const { data } = await supabase.from("goals").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  const goal = data as Goal | null;
  if (!goal) return { success: false, error: await tErr("goalNotFound") };

  const input: GoalInput = {
    kind: goal.kind,
    target: changes.target ?? goal.target_value,
    title: changes.title ?? goal.title ?? undefined,
    instrument: hasInstrumentChoice(goal.kind) && changes.instrument !== undefined ? changes.instrument : goal.instrument,
    songId: goal.song_id,
    exerciseId: goal.exercise_id,
    periodKind: changes.periodKind ?? goal.period_kind,
    start: changes.start ?? goal.start_date,
    end: changes.end ?? goal.end_date,
  };
  if (goal.reached_at || !isValid(input)) return { success: false, error: await tErr("goalInvalid") };
  const next = toMeasured(input);
  const check = await checkMeasure(next);
  if (check.error) return { success: false, error: check.error };

  const { error } = await supabase
    .from("goals")
    .update({
      target_value: next.target_value,
      instrument: next.instrument,
      start_date: next.start_date,
      end_date: next.end_date,
      period_kind: input.periodKind,
      title: goal.kind === "free" ? input.title!.trim().slice(0, 80) : null,
    })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return failure(error, "updateFailed");
  refresh(id);
  return { success: true, id };
}

/** Un objectif termine sans etre atteint repart jusqu'a dans un mois, sans perdre son compte. */
export async function extendGoal(id: string): Promise<GoalResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const today = parisDay();
  const { data, error } = await supabase
    .from("goals")
    .update({ end_date: addMonth(today), period_kind: "custom" })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("reached_at", null)
    .lt("end_date", today)
    .select("id");
  if (error) return failure(error, "updateFailed");
  if (!data || data.length === 0) return { success: false, error: await tErr("goalNotFound") };
  refresh(id);
  return { success: true, id };
}

/** Un objectif libre se coche a la main. */
export async function setFreeGoalDone(id: string, done: boolean): Promise<GoalResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .update({ reached_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("kind", "free")
    .select("id");
  if (error) return failure(error, "updateFailed");
  if (!data || data.length === 0) return { success: false, error: await tErr("goalNotFound") };
  refresh(id);
  return { success: true, id };
}

/** Montrer un objectif atteint a ses amis, ou le retirer. Sans push. */
export async function setGoalShared(id: string, shared: boolean): Promise<GoalResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const goal = (await getMyGoals()).find((g) => g.id === id);
  if (!goal?.reached_at) return { success: false, error: await tErr("goalNotFound") };

  const supabase = await createClient();
  // Une carte par objectif : repartager remplace.
  const { error: removeError } = await supabase.from("activities").delete().eq("user_id", user.id).eq("type", "goal_reached").eq("reference_id", id);
  if (removeError) {
    console.error("Error unsharing goal:", removeError);
    return { success: false, error: await tErr("deleteFailed") };
  }
  if (shared) {
    const metadata: GoalActivityMetadata = {
      kind: goal.kind,
      target_value: goal.target_value,
      title: goal.title,
      item_title: goal.item_title,
      item_cover_url: goal.item_cover_url,
      period_kind: goal.period_kind,
      start_date: goal.start_date,
      end_date: goal.end_date,
      reached_on: parisDay(goal.reached_at),
    };
    const { error } = await supabase.from("activities").insert({ user_id: user.id, type: "goal_reached", reference_id: id, metadata });
    if (error) {
      console.error("Error sharing goal:", error);
      return { success: false, error: await tErr("activityCreateFailed") };
    }
  }
  revalidatePath("/feed");
  refresh(id);
  return { success: true, id };
}

export async function deleteGoal(id: string): Promise<GoalResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const { error } = await supabase.from("goals").delete().eq("id", id).eq("user_id", user.id);
  if (error) {
    console.error("Error deleting goal:", error);
    return { success: false, error: await tErr("deleteFailed") };
  }
  refresh(id);
  return { success: true };
}
