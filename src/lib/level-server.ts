import { cache } from "react";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import {
  computeLevelPoints,
  levelFromPoints,
  type InstrumentPoints,
  type LevelInput,
  type LevelInfo,
  type LevelSessionRow,
} from "@/lib/level";
import type { Instrument } from "@/types";

/*
 * Le niveau de la personne connectee, lu sous RLS (sessions, morceaux
 * maitrises, objectifs « minutes »). Cote serveur seulement ; une lecture
 * par requete (cache).
 */

export interface MyLevel extends LevelInfo {
  instrument: Instrument;
  breakdown: InstrumentPoints;
}

export const loadLevelInput = cache(async (): Promise<(LevelInput & { masteredAt: string[] }) | null> => {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();

  const [sessions, mastered, goals, primaryInstrument] = await Promise.all([
    fetchAllRows<LevelSessionRow>((from, to) =>
      supabase
        .from("practice_sessions")
        .select("id, practiced_at, duration_minutes, song_id, bpm_achieved, instrument")
        .eq("user_id", user.id)
        .order("id")
        .range(from, to)
    ),
    fetchAllRows<{ id: string; reference_id: string | null; metadata: { instrument?: Instrument } | null; created_at: string }>((from, to) =>
      supabase
        .from("activities")
        .select("id, reference_id, metadata, created_at")
        .eq("user_id", user.id)
        .eq("type", "song_mastered")
        .order("id")
        .range(from, to)
    ),
    supabase
      .from("weekly_goals")
      .select("week_start, target_value, completed_at")
      .eq("user_id", user.id)
      .eq("kind", "minutes"),
    getMyPrimaryInstrument(),
  ]);

  return {
    primaryInstrument,
    sessions,
    mastered: mastered.map((m) => ({ songId: m.reference_id, instrument: m.metadata?.instrument ?? null })),
    masteredAt: mastered.map((m) => m.created_at),
    minuteGoals: (goals.data ?? []).map((g) => ({
      week_start: g.week_start as string,
      target_value: (g.target_value as number | null) ?? null,
      completed: g.completed_at !== null,
    })),
  };
});

function toLevels(input: LevelInput): MyLevel[] {
  return computeLevelPoints(input).map((breakdown) => ({
    instrument: breakdown.instrument,
    breakdown,
    ...levelFromPoints(breakdown.total),
  }));
}

/** Les niveaux, l'instrument principal d'abord. */
export const getMyLevels = cache(async (): Promise<MyLevel[]> => {
  const input = await loadLevelInput();
  if (!input) return [];
  const levels = toLevels(input);
  return [
    ...levels.filter((l) => l.instrument === input.primaryInstrument),
    ...levels.filter((l) => l.instrument !== input.primaryInstrument && l.points > 0),
  ];
});

/**
 * Ce qu'une session vient de rapporter sur son instrument : le niveau avec
 * et sans ses lignes (et les morceaux maitrises depuis son debut).
 */
export async function getSessionLevelGain(
  rowIds: string[],
  instrument: Instrument,
  since: string
): Promise<{ before: LevelInfo; after: LevelInfo; gained: number } | null> {
  const input = await loadLevelInput();
  if (!input) return null;
  const ids = new Set(rowIds);
  const without: LevelInput = {
    ...input,
    sessions: input.sessions.filter((s) => !ids.has(s.id)),
    mastered: input.mastered.filter((_, i) => input.masteredAt[i] < since),
  };
  const pick = (levels: MyLevel[]) => levels.find((l) => l.instrument === instrument) ?? null;
  const after = pick(toLevels(input));
  const before = pick(toLevels(without));
  if (!after) return null;
  const base = before ?? levelFromPoints(0);
  return { before: base, after, gained: after.points - base.points };
}
