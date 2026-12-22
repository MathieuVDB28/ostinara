import { cache } from "react";
import { getLocale } from "next-intl/server";
import { createClient as createServiceRoleClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/config";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import { requirePaidPlan } from "@/lib/actions/plan";
import { localizeExercise } from "@/lib/exercise-i18n";
import { songTempoProgress } from "@/lib/song-progress";
import { parisDay } from "@/lib/streak";
import {
  goalPace,
  goalStatus,
  measureGoal,
  needsSong,
  type GoalJournal,
  type GoalPace,
  type GoalSessionRow,
  type GoalStatus,
  type MeasuredGoal,
} from "@/lib/goals";
import type { Exercise, Goal, Instrument, Song, SongPart } from "@/types";

/*
 * Mes objectifs, lus sous RLS et mesures d'apres le journal. Cote serveur
 * seulement. `reached_at` est ecrit ici (service role) quand la mesure passe
 * la cible, avec la date ou elle l'a passee : ouvrir la page en retard ne
 * change rien.
 */

export interface GoalView extends Goal {
  status: GoalStatus;
  current: number;
  percent: number;
  /** Pro et Band ; null sinon, ou quand on ne peut pas le dire. */
  pace: GoalPace;
}

/** Lire pour quelqu'un sans sa session : le cron, au service role. */
export interface GoalReader {
  supabase: SupabaseClient;
  userId: string;
  primaryInstrument: Instrument;
  /** Le jour du cron, a Paris. */
  today: string;
}

/** Tout ce qu'il faut pour mesurer ces objectifs, en une lecture chacun. */
export async function loadGoalJournal(goals: MeasuredGoal[], reader?: GoalReader): Promise<GoalJournal | null> {
  const user = reader ? { id: reader.userId } : await getAuthenticatedUser();
  if (!user) return null;
  const supabase = reader?.supabase ?? (await createClient());
  const songIds = [...new Set(goals.filter((g) => needsSong(g.kind)).map((g) => g.song_id).filter((id): id is string => !!id))];
  const exerciseIds = [...new Set(goals.map((g) => g.exercise_id).filter((id): id is string => !!id))];
  const has = (...kinds: string[]) => goals.some((g) => kinds.includes(g.kind));

  const [primaryInstrument, sessions, exercises, mastered, songs, covers, records] = await Promise.all([
    reader ? reader.primaryInstrument : getMyPrimaryInstrument(),
    // Tout l'historique : les records d'avant la periode comptent (BPM gagnes, tempo).
    has("minutes", "sessions", "days", "bpm", "tempo", "song")
      ? fetchAllRows<GoalSessionRow>((from, to) =>
          supabase
            .from("practice_sessions")
            .select("id, session_group_id, practiced_at, duration_minutes, song_id, bpm_achieved, instrument")
            .eq("user_id", user.id)
            .order("id")
            .range(from, to)
        )
      : Promise.resolve([]),
    exerciseIds.length
      ? fetchAllRows<{ id: string; practice_session_id: string; exercise_id: string; bpm_achieved: number; session: { practiced_at: string } | { practiced_at: string }[] }>(
          (from, to) =>
            supabase
              .from("practice_session_exercises")
              .select("id, practice_session_id, exercise_id, bpm_achieved, session:practice_sessions!inner(practiced_at, user_id)")
              .eq("session.user_id", user.id)
              .in("exercise_id", exerciseIds)
              .not("bpm_achieved", "is", null)
              .order("id")
              .range(from, to)
        )
      : Promise.resolve([]),
    has("mastered", "song")
      ? fetchAllRows<{ id: string; reference_id: string | null; metadata: { instrument?: Instrument } | null; created_at: string }>(
          (from, to) =>
            supabase
              .from("activities")
              .select("id, reference_id, metadata, created_at")
              .eq("user_id", user.id)
              .eq("type", "song_mastered")
              .order("id")
              .range(from, to)
        )
      : Promise.resolve([]),
    songIds.length
      ? supabase
          .from("songs")
          .select("id, target_bpm, tab_bpm, spotify_bpm, parts:song_parts(instrument, status, progress_percent)")
          .eq("user_id", user.id)
          .in("id", songIds)
      : Promise.resolve({ data: [], error: null }),
    has("covers")
      ? fetchAllRows<{ id: string; created_at: string }>((from, to) =>
          supabase.from("covers").select("id, created_at").eq("user_id", user.id).order("id").range(from, to)
        )
      : Promise.resolve([]),
    exerciseIds.length
      ? supabase.from("user_exercises").select("exercise_id, best_bpm").eq("user_id", user.id).in("exercise_id", exerciseIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (songs.error) throw songs.error;
  if (records.error) throw records.error;

  const parts: GoalJournal["parts"] = new Map();
  for (const song of (songs.data ?? []) as unknown as (Pick<Song, "id" | "target_bpm" | "tab_bpm" | "spotify_bpm"> & { parts: SongPart[] })[]) {
    for (const part of song.parts) {
      const tempos = sessions
        .filter((s) => s.song_id === song.id && s.bpm_achieved && (s.instrument ?? primaryInstrument) === part.instrument)
        .map((s) => s.bpm_achieved!);
      const tempo = tempos.length ? songTempoProgress(song, Math.max(...tempos)) : null;
      parts.set(`${song.id}:${part.instrument}`, {
        mastered: part.status === "mastered",
        percent: tempo?.percent ?? part.progress_percent ?? 0,
      });
    }
  }

  return {
    today: reader?.today ?? parisDay(),
    primaryInstrument,
    sessions,
    exercises: exercises.map((e) => ({
      session_id: e.practice_session_id,
      exercise_id: e.exercise_id,
      bpm: e.bpm_achieved,
      practiced_at: (Array.isArray(e.session) ? e.session[0] : e.session).practiced_at,
    })),
    exerciseBest: new Map((records.data ?? []).map((r) => [r.exercise_id as string, (r.best_bpm as number | null) ?? 0])),
    mastered: mastered.filter((m) => m.reference_id).map((m) => ({ songId: m.reference_id!, instrument: m.metadata?.instrument ?? null, at: m.created_at })),
    parts,
    covers: covers.map((c) => c.created_at),
  };
}

/** Les lignes et le journal, lus une fois par requete (page, plan de la semaine, bilan de session). */
const loadMine = cache(async (): Promise<{ goals: Goal[]; journal: GoalJournal; paid: boolean } | null> => {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("goals").select("*").eq("user_id", user.id).order("end_date").limit(500);
  if (error) {
    console.error("Error fetching goals:", error);
    return null;
  }
  const goals = (data ?? []) as Goal[];
  if (goals.length === 0) return null;
  const [journal, plan] = await Promise.all([loadGoalJournal(goals), requirePaidPlan(), localizeItems(goals)]);
  return journal && { goals, journal, paid: plan.allowed };
});

/** Mes objectifs, mesures. Ceux qui viennent d'etre atteints sont enregistres comme tels. */
export const getMyGoals = cache(async (): Promise<GoalView[]> => {
  const [user, mine] = await Promise.all([getAuthenticatedUser(), loadMine()]);
  if (!user || !mine) return [];
  const { goals, journal, paid } = mine;

  const changes: { id: string; reached_at: string | null }[] = [];
  const views = goals.map((row): GoalView => {
    const goal = { ...row };
    const measure = measureGoal(goal, journal);
    if (goal.kind !== "free") {
      const itemGone = (needsSong(goal.kind) && !goal.song_id) || (goal.kind === "exercise_tempo" && !goal.exercise_id);
      if (!row.reached_at && measure.reachedAt) goal.reached_at = measure.reachedAt;
      // Une session corrigee ou effacee pendant la periode : l'objectif suit
      // le journal. Une fois la periode finie, il reste acquis.
      if (row.reached_at && !measure.reachedAt && !itemGone && goal.end_date >= journal.today) goal.reached_at = null;
      if (Boolean(goal.reached_at) !== Boolean(row.reached_at)) changes.push({ id: goal.id, reached_at: goal.reached_at });
    }
    const status = goalStatus(goal, journal.today);
    return {
      ...goal,
      status,
      current: measure.current,
      percent: status === "reached" ? 100 : Math.min(99, measure.percent),
      pace: paid && status === "running" ? goalPace(goal, measure, journal) : null,
    };
  });

  if (changes.length > 0) await saveReached(user.id, changes);
  return views;
});

/** Ce qu'une session vient de faire avancer, l'objectif atteint d'abord. */
export interface SessionGoalGain {
  goal: GoalView;
  before: { current: number; percent: number };
  reachedNow: boolean;
}

const MAX_GAINS = 3;

export async function getSessionGoalGains(rowIds: string[], since: string): Promise<SessionGoalGain[]> {
  const [mine, views] = await Promise.all([loadMine(), getMyGoals()]);
  if (!mine) return [];
  const { journal } = mine;
  const ids = new Set(rowIds);
  const masteredNow = new Set(
    journal.mastered.filter((m) => m.at >= since).map((m) => `${m.songId}:${m.instrument ?? journal.primaryInstrument}`)
  );
  // Le meme journal, sans cette session ni ce qui a ete maitrise depuis son debut.
  const without: GoalJournal = {
    ...journal,
    sessions: journal.sessions.filter((s) => !ids.has(s.id)),
    exercises: journal.exercises.filter((e) => !ids.has(e.session_id)),
    exerciseBest: new Map(),
    mastered: journal.mastered.filter((m) => m.at < since),
    parts: new Map([...journal.parts].map(([key, part]) => [key, masteredNow.has(key) ? { ...part, mastered: false } : part])),
  };
  return views
    .filter((goal) => goal.kind !== "free" && (goal.status === "running" || (goal.reached_at && parisDay(goal.reached_at) >= parisDay(since))))
    .map((goal) => {
      const measure = measureGoal(goal, without);
      return { goal, before: { current: measure.current, percent: measure.percent }, reachedNow: goal.status === "reached" && !measure.reachedAt };
    })
    .filter((gain) => gain.reachedNow || gain.goal.current > gain.before.current)
    .sort((a, b) => Number(b.reachedNow) - Number(a.reachedNow) || b.goal.percent - a.goal.percent)
    .slice(0, MAX_GAINS);
}

function serviceRole(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createServiceRoleClient(url, key, { auth: { persistSession: false } }) : null;
}

/** Le nom d'un exercice systeme dans la langue de la page. */
export async function localizeItems(goals: Goal[], options?: { locale: Locale }): Promise<void> {
  const ids = [...new Set(goals.map((g) => g.exercise_id).filter((id): id is string => !!id))];
  if (ids.length === 0) return;
  // Avec une langue imposee, on est dans le cron : pas de session a lire.
  const supabase = (options && serviceRole()) || (await createClient());
  const [{ data }, locale] = await Promise.all([supabase.from("exercises").select("*").in("id", ids), options?.locale ?? getLocale()]);
  const names = new Map(((data ?? []) as Exercise[]).map((e) => [e.id, localizeExercise(e, locale).name]));
  for (const goal of goals) {
    if (goal.exercise_id) goal.item_title = names.get(goal.exercise_id) ?? goal.item_title;
  }
}

/** `reached_at` ne s'ecrit pas depuis le navigateur (check_goal) : service role. */
async function saveReached(userId: string, changes: { id: string; reached_at: string | null }[]): Promise<void> {
  const admin = serviceRole();
  if (!admin) return;
  const results = await Promise.all(
    changes.map(({ id, reached_at }) => admin.from("goals").update({ reached_at }).eq("id", id).eq("user_id", userId))
  );
  for (const { error } of results) if (error) console.error("Error saving reached goal:", error);
}
