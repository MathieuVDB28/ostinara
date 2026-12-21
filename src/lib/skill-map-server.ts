import { cache } from "react";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getExercises } from "@/lib/actions/exercises";
import { getMyInstruments } from "@/lib/actions/instruments";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import { buildSkillMap, SKILL_WINDOW_DAYS, type SkillExercise, type SkillMap, type SkillMinutes } from "@/lib/skill-map";
import type { ExerciseCategory, Instrument } from "@/types";

/**
 * Les cartes des competences de la personne connectee, une par instrument
 * joue (le principal d'abord). Lu sous RLS : ses exercices (avec sa
 * progression) et le temps d'exercice de ses sessions des 8 dernieres
 * semaines. Une lecture par requete (cache).
 */
export const getMySkillMaps = cache(async (): Promise<SkillMap[]> => {
  const user = await getAuthenticatedUser();
  if (!user) return [];
  const supabase = await createClient();
  const since = new Date(Date.now() - SKILL_WINDOW_DAYS * 86_400_000).toISOString();

  const [exercises, instruments, primary, rows] = await Promise.all([
    getExercises(),
    getMyInstruments(),
    getMyPrimaryInstrument(),
    fetchAllRows<{
      id: string;
      exercise_id: string | null;
      exercise_category: ExerciseCategory | null;
      duration_minutes: number;
      practice_sessions: { instrument: Instrument | null } | { instrument: Instrument | null }[] | null;
    }>((from, to) =>
      supabase
        .from("practice_session_exercises")
        .select("id, exercise_id, exercise_category, duration_minutes, practice_sessions!inner(instrument, user_id, practiced_at)")
        .eq("practice_sessions.user_id", user.id)
        .gte("practice_sessions.practiced_at", since)
        .order("id")
        .range(from, to)
    ),
  ]);

  const categoryOf = new Map(exercises.map((e) => [e.id, e.category]));
  const minutes: SkillMinutes[] = rows.flatMap((row) => {
    const category = row.exercise_category ?? (row.exercise_id ? categoryOf.get(row.exercise_id) : undefined);
    if (!category) return [];
    const session = Array.isArray(row.practice_sessions) ? row.practice_sessions[0] : row.practice_sessions;
    return [{ category, instrument: session?.instrument ?? primary, minutes: row.duration_minutes }];
  });

  const skillExercises: SkillExercise[] = exercises.map((e) => ({
    id: e.id,
    name: e.name,
    category: e.category,
    instruments: e.instruments ?? [],
    starting_bpm: e.starting_bpm ?? null,
    target_bpm: e.target_bpm ?? null,
    is_system: e.is_system,
    best_bpm: e.user_progress?.best_bpm ?? null,
  }));

  const played = instruments.map((i) => i.instrument);
  const ordered = [primary, ...played.filter((i) => i !== primary)];
  return [...new Set(ordered)].map((instrument) => buildSkillMap(instrument, skillExercises, minutes));
});
