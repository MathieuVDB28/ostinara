import { cache } from "react";
import { getLocale } from "next-intl/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { localizeExercise } from "@/lib/exercise-i18n";
import { parisDay } from "@/lib/streak";
import type { Locale } from "@/i18n/config";
import { PATHS, PATHS_BY_ID, pathKeys, pathLength, pathSession, type PathDef } from "./catalog";
import type { Exercise, ExerciseCategory } from "@/types";

/*
 * L'avancement des parcours guides, lu sous RLS. Un jour est fait des
 * qu'une session de ce jour (heure de Paris), depuis le debut du parcours,
 * contient un exercice du parcours : rien d'autre n'est enregistre.
 */

export interface PathProgress {
  pathId: string;
  startedAt: string;
  total: number;
  /** Seances faites (jours distincts), bornees au total. */
  done: number;
  /** La seance d'aujourd'hui est faite. */
  todayDone: boolean;
  finished: boolean;
  /** La prochaine seance a jouer (1 a total), ou null si le parcours est fini. */
  nextDay: number | null;
}

export interface PathSessionItem {
  exerciseId: string;
  name: string;
  category: ExerciseCategory;
  bpm: number;
  minutes: number;
}

/** Les exercices systeme des parcours, par cle, dans la langue de la page. */
export const getPathExercises = cache(async (): Promise<Map<string, Exercise>> => {
  const supabase = await createClient();
  const keys = [...new Set(PATHS.flatMap(pathKeys))];
  const { data } = await supabase.from("exercises").select("*").in("system_key", keys);
  const locale = (await getLocale()) as Locale;
  return new Map((data ?? []).map((e) => [e.system_key as string, localizeExercise(e as Exercise, locale)]));
});

/** Mes parcours commences, avec leur avancement. */
export const getMyPaths = cache(async (): Promise<PathProgress[]> => {
  const user = await getAuthenticatedUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data: enrollments } = await supabase
    .from("path_enrollments")
    .select("path_id, started_at")
    .eq("user_id", user.id)
    .order("started_at", { ascending: false });
  const rows = (enrollments ?? []).filter((e) => PATHS_BY_ID[e.path_id as string]);
  if (rows.length === 0) return [];

  const exercises = await getPathExercises();
  const oldest = rows.reduce((min, r) => ((r.started_at as string) < min ? (r.started_at as string) : min), rows[0].started_at as string);
  const ids = [...exercises.values()].map((e) => e.id);
  const played = ids.length
    ? await fetchAllRows<{ id: string; exercise_id: string | null; practice_sessions: { practiced_at: string } | { practiced_at: string }[] | null }>(
        (from, to) =>
          supabase
            .from("practice_session_exercises")
            .select("id, exercise_id, practice_sessions!inner(practiced_at, user_id)")
            .eq("practice_sessions.user_id", user.id)
            .gte("practice_sessions.practiced_at", oldest)
            .in("exercise_id", ids)
            .order("id")
            .range(from, to)
      )
    : [];

  const today = parisDay();
  return rows.map((row) => {
    const path = PATHS_BY_ID[row.path_id as string] as PathDef;
    const startedAt = row.started_at as string;
    const mine = new Set(pathKeys(path).map((k) => exercises.get(k)?.id).filter(Boolean));
    const days = new Set(
      played
        .filter((p) => p.exercise_id && mine.has(p.exercise_id))
        .map((p) => (Array.isArray(p.practice_sessions) ? p.practice_sessions[0] : p.practice_sessions)?.practiced_at)
        .filter((at): at is string => !!at && at >= startedAt)
        .map((at) => parisDay(at))
    );
    const total = pathLength(path);
    const done = Math.min(days.size, total);
    const finished = done >= total;
    const todayDone = days.has(today);
    return {
      pathId: path.id,
      startedAt,
      total,
      done,
      todayDone,
      finished,
      nextDay: finished ? null : done + 1,
    };
  });
});

/** La seance a jouer d'un parcours commence (exercices traduits). */
export async function getPathSessionItems(pathId: string, day: number): Promise<PathSessionItem[]> {
  const path = PATHS_BY_ID[pathId];
  if (!path) return [];
  const exercises = await getPathExercises();
  return pathSession(path, day).items.flatMap((item) => {
    const exercise = exercises.get(item.key);
    return exercise ? [{ exerciseId: exercise.id, name: exercise.name, category: exercise.category, bpm: item.bpm, minutes: item.minutes }] : [];
  });
}

/** Le parcours dont la seance du jour reste a jouer (le plus recent), pour l'accueil. */
export async function getTodayPath(): Promise<{ progress: PathProgress; items: PathSessionItem[] } | null> {
  const paths = await getMyPaths();
  const active = paths.find((p) => !p.finished && !p.todayDone && p.nextDay);
  if (!active?.nextDay) return null;
  const items = await getPathSessionItems(active.pathId, active.nextDay);
  return items.length ? { progress: active, items } : null;
}
