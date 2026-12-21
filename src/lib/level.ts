/**
 * Le niveau du musicien, par instrument.
 *
 * Des points gagnes en jouant, jamais en cliquant :
 * - 1 point par minute jouee, 180 au plus par jour (jour de Paris) ;
 * - 5 points par BPM gagne sur un record (un morceau, un instrument), 20 BPM
 *   comptes au plus par record, contre les saisies farfelues ;
 * - 100 points par morceau maitrise, une fois par instrument ;
 * - 50 points par semaine bouclee (objectif « minutes » du plan tenu),
 *   portes a l'instrument principal.
 *
 * Passer du niveau n au niveau n + 1 demande 200 + 100 × n points. Tout
 * l'historique compte. Rien n'est stocke : la Server Action
 * (lib/actions/level.ts) passe les lignes, ce module compte.
 */

import { parisDay } from "@/lib/streak";
import type { Instrument } from "@/types";

export const LEVEL_RULES = {
  pointsPerMinute: 1,
  maxMinutesPerDay: 180,
  pointsPerBpm: 5,
  maxBpmPerRecord: 20,
  pointsPerMastered: 100,
  pointsPerWeek: 50,
} as const;

/** Les points pour passer du niveau `level` au suivant. */
export function pointsToNext(level: number): number {
  return 200 + 100 * level;
}

export interface LevelInfo {
  level: number;
  points: number;
  /** Points deja faits dans le niveau en cours. */
  intoLevel: number;
  /** Points du niveau en cours au suivant. */
  span: number;
  /** Ce qui manque pour le niveau suivant. */
  remaining: number;
}

export function levelFromPoints(points: number): LevelInfo {
  let level = 1;
  let floor = 0;
  while (points >= floor + pointsToNext(level)) {
    floor += pointsToNext(level);
    level += 1;
  }
  const span = pointsToNext(level);
  return { level, points, intoLevel: points - floor, span, remaining: floor + span - points };
}

export interface LevelSessionRow {
  id: string;
  practiced_at: string;
  duration_minutes: number;
  song_id: string | null;
  bpm_achieved: number | null;
  instrument: Instrument | null;
}

export interface LevelInput {
  primaryInstrument: Instrument;
  sessions: LevelSessionRow[];
  /** Activites song_mastered : le morceau et l'instrument (sinon le principal). */
  mastered: { songId: string | null; instrument: Instrument | null }[];
  /** Objectifs « minutes » du plan : le lundi, la cible, coche a la main ou non. */
  minuteGoals: { week_start: string; target_value: number | null; completed: boolean }[];
}

export interface InstrumentPoints {
  instrument: Instrument;
  minutes: number;
  bpm: number;
  mastered: number;
  weeks: number;
  total: number;
}

function emptyPoints(instrument: Instrument): InstrumentPoints {
  return { instrument, minutes: 0, bpm: 0, mastered: 0, weeks: 0, total: 0 };
}

/** Les points de chaque instrument, dans l'ordre des points (le plus fort d'abord). */
export function computeLevelPoints(input: LevelInput): InstrumentPoints[] {
  const { primaryInstrument: primary } = input;
  const byInstrument = new Map<Instrument, InstrumentPoints>();
  const of = (instrument: Instrument) => {
    if (!byInstrument.has(instrument)) byInstrument.set(instrument, emptyPoints(instrument));
    return byInstrument.get(instrument)!;
  };

  // Minutes, plafonnees par jour et par instrument.
  const perDay = new Map<string, number>();
  for (const s of input.sessions) {
    const instrument = s.instrument ?? primary;
    const key = `${instrument}|${parisDay(s.practiced_at)}`;
    perDay.set(key, (perDay.get(key) ?? 0) + s.duration_minutes);
  }
  for (const [key, minutes] of perDay) {
    const instrument = key.split("|")[0] as Instrument;
    of(instrument).minutes += Math.min(minutes, LEVEL_RULES.maxMinutesPerDay) * LEVEL_RULES.pointsPerMinute;
  }

  // Records : chaque tempo au-dessus du meilleur d'avant, dans l'ordre du temps.
  const best = new Map<string, number>();
  const ordered = [...input.sessions]
    .filter((s) => s.song_id && s.bpm_achieved)
    .sort((a, b) => a.practiced_at.localeCompare(b.practiced_at) || a.id.localeCompare(b.id));
  for (const s of ordered) {
    const instrument = s.instrument ?? primary;
    const key = `${s.song_id}|${instrument}`;
    const previous = best.get(key);
    if (previous !== undefined && s.bpm_achieved! > previous) {
      of(instrument).bpm += Math.min(s.bpm_achieved! - previous, LEVEL_RULES.maxBpmPerRecord) * LEVEL_RULES.pointsPerBpm;
    }
    best.set(key, Math.max(previous ?? 0, s.bpm_achieved!));
  }

  // Morceaux maitrises, une fois par morceau et instrument.
  const seen = new Set<string>();
  for (const m of input.mastered) {
    const instrument = m.instrument ?? primary;
    const key = `${m.songId ?? "?"}|${instrument}`;
    if (!m.songId || seen.has(key)) continue;
    seen.add(key);
    of(instrument).mastered += LEVEL_RULES.pointsPerMastered;
  }

  // Semaines bouclees : l'objectif « minutes » tenu (au journal ou coche).
  const minutesByWeek = new Map<string, number>();
  for (const s of input.sessions) {
    const day = parisDay(s.practiced_at);
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const monday = date.toISOString().slice(0, 10);
    minutesByWeek.set(monday, (minutesByWeek.get(monday) ?? 0) + s.duration_minutes);
  }
  const doneWeeks = new Set<string>();
  for (const goal of input.minuteGoals) {
    if (goal.completed || (goal.target_value && (minutesByWeek.get(goal.week_start) ?? 0) >= goal.target_value)) {
      doneWeeks.add(goal.week_start);
    }
  }
  if (doneWeeks.size) of(primary).weeks += doneWeeks.size * LEVEL_RULES.pointsPerWeek;

  const list = [...byInstrument.values()].map((p) => ({ ...p, total: p.minutes + p.bpm + p.mastered + p.weeks }));
  if (!list.some((p) => p.instrument === primary)) list.push(emptyPoints(primary));
  return list.sort((a, b) => b.total - a.total);
}
