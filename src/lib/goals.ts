/**
 * Les objectifs personnels : types, periodes et mesure.
 *
 * Rien n'est stocke de l'avancement : il se recalcule d'apres le journal
 * (sessions, morceaux maitrises, covers), depuis le debut de la periode, aux
 * jours de Paris. Module pur, lu par le serveur (lib/goals-server.ts) comme
 * par le formulaire.
 */

import { computeBpmGains } from "@/lib/year-recap";
import { dayNumber, parisDay, shiftDay } from "@/lib/streak";
import { projectTempoGoal } from "@/lib/tempo-goals";
import { slowPracticeFloor } from "@/lib/song-progress";
import type { Goal, GoalKind, GoalPeriodKind, Instrument } from "@/types";

/** Free : objectifs en cours ou a venir (aussi verifie en base, check_goal). */
export const FREE_GOAL_LIMIT = 2;

export const GOAL_KINDS: GoalKind[] = [
  "minutes", "sessions", "days", "mastered", "song", "tempo", "exercise_tempo", "bpm", "covers", "free",
];

/** Reserves a Pro et Band. */
export const isTempoKind = (kind: GoalKind) => kind === "tempo" || kind === "exercise_tempo";
/** Sans cible chiffree a choisir. */
export const isSingleKind = (kind: GoalKind) => kind === "song" || kind === "free";
/** Se mesurent sur un instrument ou sur tous. */
export const hasInstrumentChoice = (kind: GoalKind) => ["minutes", "sessions", "days", "mastered", "bpm"].includes(kind);
/** Portent sur la partie d'un morceau, donc sur un instrument precis. */
export const needsSong = (kind: GoalKind) => kind === "song" || kind === "tempo";

export type GoalStatus = "running" | "upcoming" | "reached" | "ended";

export function goalStatus(goal: Pick<Goal, "reached_at" | "start_date" | "end_date">, today: string = parisDay()): GoalStatus {
  if (goal.reached_at) return "reached";
  if (goal.end_date < today) return "ended";
  return goal.start_date > today ? "upcoming" : "running";
}

// ---------------------------------------------------------------------------
// Periodes
// ---------------------------------------------------------------------------

export interface GoalPeriod {
  kind: GoalPeriodKind;
  start: string;
  end: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** La periode de `months` mois qui contient le mois `index` (annee * 12 + mois). */
function monthsPeriod(kind: GoalPeriodKind, index: number, months: number): GoalPeriod {
  const start = Math.floor(index / months) * months;
  const day = (i: number) => `${Math.floor(i / 12)}-${pad((i % 12) + 1)}-01`;
  return { kind, start: day(start), end: shiftDay(day(start + months), -1) };
}

/** Les periodes proposees : la periode en cours et les suivantes. */
export function periodOptions(kind: Exclude<GoalPeriodKind, "custom">, today: string = parisDay()): GoalPeriod[] {
  const [y, m] = today.split("-").map(Number);
  const index = y * 12 + (m - 1);
  const months = { month: 1, quarter: 3, year: 12 }[kind];
  return Array.from({ length: kind === "month" ? 3 : 2 }, (_, i) => monthsPeriod(kind, index + i * months, months));
}

/** Un mois plus tard, ramene au dernier jour quand le mois est plus court. */
export function addMonth(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const next = monthsPeriod("month", y * 12 + m, 1);
  const last = Number(next.end.slice(8));
  return `${next.end.slice(0, 8)}${pad(Math.min(d, last))}`;
}

export function isValidDay(day: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) && shiftDay(day, 0) === day;
}

const periodDays = (period: { start: string; end: string }) => dayNumber(period.end) - dayNumber(period.start) + 1;

/** Compte pour le badge « Parole tenue » : atteint, mesure par l'app, sur au moins une semaine. */
export function countsAsKept(goal: Pick<Goal, "kind" | "reached_at" | "start_date" | "end_date">): boolean {
  return Boolean(goal.reached_at) && goal.kind !== "free" && periodDays({ start: goal.start_date, end: goal.end_date }) >= 7;
}

/** Les objectifs qui se sont joues entre ces deux jours, pour les bilans : atteints, ou finis sans l'etre. */
export function closedBetween<G extends { status: GoalStatus; reached_at: string | null; end_date: string }>(goals: G[], first: string, last: string): G[] {
  const day = (goal: G) => (goal.reached_at ? parisDay(goal.reached_at) : goal.end_date);
  return goals
    .filter((goal) => (goal.status === "reached" || goal.status === "ended") && day(goal) >= first && day(goal) <= last)
    .sort((a, b) => Number(b.status === "reached") - Number(a.status === "reached") || day(a).localeCompare(day(b)));
}

/** La cible proposee : ce qui est deja fait, plus une allure raisonnable sur le temps qui reste. */
export function suggestTarget(kind: GoalKind, period: { start: string; end: string }, current: number, today: string = parisDay()): number {
  const perMonth = { minutes: 600, sessions: 12, days: 12, mastered: 1, bpm: 20, covers: 1 }[kind as "minutes"] ?? 1;
  const months = periodDays({ start: period.start > today ? period.start : today, end: period.end }) / 30.4;
  const long = months > 2;
  const step = { minutes: long ? 300 : 60, sessions: long ? 5 : 1, bpm: 5 }[kind as "minutes"] ?? 1;
  const target = Math.max(Math.round((current + perMonth * months) / step), Math.floor(current / step) + 1) * step;
  // Impossible de jouer plus de jours que la periode n'en compte.
  return kind === "days" ? Math.min(target, periodDays(period)) : target;
}

// ---------------------------------------------------------------------------
// Mesure
// ---------------------------------------------------------------------------

export interface GoalSessionRow {
  id: string;
  session_group_id: string | null;
  practiced_at: string;
  duration_minutes: number;
  song_id: string | null;
  bpm_achieved: number | null;
  instrument: Instrument | null;
}

/** Ce que l'app sait deja, lu une fois pour tous les objectifs. */
export interface GoalJournal {
  today: string;
  primaryInstrument: Instrument;
  sessions: GoalSessionRow[];
  /** Exercices notes en session, avec leur tempo. */
  exercises: { session_id: string; exercise_id: string; practiced_at: string; bpm: number }[];
  /** Le record garde sur la fiche de chaque exercice (user_exercises), sans date. */
  exerciseBest: Map<string, number>;
  /** Activites song_mastered. */
  mastered: { songId: string; instrument: Instrument | null; at: string }[];
  /** Ou en est la partie de chaque morceau vise (cle `morceau:instrument`). */
  parts: Map<string, { mastered: boolean; percent: number }>;
  covers: string[];
}

export interface GoalMeasure {
  current: number;
  /** 0 a 100. */
  percent: number;
  /** L'instant ou la cible a ete passee, dans la periode. */
  reachedAt: string | null;
}

export type MeasuredGoal = Pick<
  Goal,
  "kind" | "target_value" | "instrument" | "song_id" | "exercise_id" | "start_date" | "end_date" | "baseline_value"
>;

const percentOf = (value: number, target: number, from = 0) =>
  Math.min(100, Math.max(0, Math.floor(((value - from) / Math.max(1, target - from)) * 100)));

/** Le premier instant ou un cumul atteint la cible. */
function cumulate(steps: { at: string; add: number }[], target: number): { total: number; at: string | null } {
  let total = 0;
  let at: string | null = null;
  for (const step of steps) {
    total += step.add;
    if (at === null && total >= target) at = step.at;
  }
  return { total, at };
}

export function measureGoal(goal: MeasuredGoal, journal: GoalJournal): GoalMeasure {
  const { primaryInstrument } = journal;
  const last = goal.end_date < journal.today ? goal.end_date : journal.today;
  const inPeriod = (at: string) => {
    const day = parisDay(at);
    return day >= goal.start_date && day <= last;
  };
  const byDate = <T extends { at: string }>(rows: T[]) => [...rows].sort((a, b) => a.at.localeCompare(b.at));
  const played = (row: { instrument: Instrument | null }) => !goal.instrument || (row.instrument ?? primaryInstrument) === goal.instrument;
  const counted = (steps: { at: string; add: number }[]): GoalMeasure => {
    const { total, at } = cumulate(steps, goal.target_value);
    return { current: total, percent: percentOf(total, goal.target_value), reachedAt: at };
  };

  const sessions = () =>
    byDate(journal.sessions.filter((s) => played(s) && inPeriod(s.practiced_at)).map((s) => ({ ...s, at: s.practiced_at })));

  /** Une seule fois par cle : une session a plusieurs lignes, un jour a plusieurs sessions. */
  const distinct = <T extends { at: string }>(rows: T[], key: (row: T) => string) => {
    const seen = new Set<string>();
    return rows.filter((row) => !seen.has(key(row)) && seen.add(key(row))).map((row) => ({ at: row.at, add: 1 }));
  };

  switch (goal.kind) {
    case "minutes":
      return counted(sessions().map((s) => ({ at: s.at, add: s.duration_minutes })));
    case "sessions":
      return counted(distinct(sessions(), (s) => s.session_group_id ?? s.id));
    case "days":
      return counted(distinct(sessions(), (s) => parisDay(s.at)));
    case "mastered":
      return counted(distinct(byDate(journal.mastered.filter((m) => played(m) && inPeriod(m.at))), (m) => m.songId));
    case "covers":
      return counted(byDate(journal.covers.filter(inPeriod).map((at) => ({ at, add: 1 }))));

    case "bpm": {
      const rows = sessions().filter((s) => s.song_id && s.bpm_achieved);
      const before = new Map<string, number>();
      for (const s of journal.sessions) {
        if (!s.song_id || !s.bpm_achieved || parisDay(s.practiced_at) >= goal.start_date) continue;
        const key = `${s.song_id}:${s.instrument ?? primaryInstrument}`;
        before.set(key, Math.max(before.get(key) ?? 0, s.bpm_achieved));
      }
      const { total } = computeBpmGains(rows, before, primaryInstrument);
      // Le meme compte, record apres record, pour dater le passage de la cible.
      const best = new Map(before);
      const steps = rows.map((s) => {
        const key = `${s.song_id}:${s.instrument ?? primaryInstrument}`;
        const previous = best.get(key) ?? s.bpm_achieved!;
        best.set(key, Math.max(previous, s.bpm_achieved!));
        return { at: s.at, add: Math.max(0, s.bpm_achieved! - previous) };
      });
      return { current: total, percent: percentOf(total, goal.target_value), reachedAt: cumulate(steps, goal.target_value).at };
    }

    case "tempo":
    case "exercise_tempo": {
      const points = tempoPoints(goal, journal).filter((p) => parisDay(p.at) <= last);
      const running = goal.start_date <= journal.today && goal.end_date >= journal.today;
      const record = running && goal.exercise_id ? journal.exerciseBest.get(goal.exercise_id) ?? 0 : 0;
      const best = Math.max(goal.baseline_value ?? 0, record, ...points.map((p) => p.bpm));
      const hit = points.find((p) => p.bpm >= goal.target_value && parisDay(p.at) >= goal.start_date);
      // Deja tenu avant le debut (objectif repris) : atteint au debut.
      const already = points.some((p) => p.bpm >= goal.target_value) && goal.start_date <= journal.today;
      const from = goal.baseline_value ?? Math.min(slowPracticeFloor(goal.target_value), goal.target_value - 1);
      return {
        current: best,
        percent: percentOf(best, goal.target_value, from),
        reachedAt: hit?.at ?? (already ? `${goal.start_date}T12:00:00Z` : record >= goal.target_value ? new Date().toISOString() : null),
      };
    }

    case "song": {
      const instrument = goal.instrument ?? primaryInstrument;
      const part = journal.parts.get(`${goal.song_id}:${instrument}`);
      if (!part?.mastered) return { current: 0, percent: Math.min(99, part?.percent ?? 0), reachedAt: null };
      const at = byDate(
        journal.mastered.filter((m) => m.songId === goal.song_id && (m.instrument ?? primaryInstrument) === instrument)
      ).find((m) => inPeriod(m.at))?.at;
      // Remaitrise : l'activite n'est postee qu'une fois, la date est celle du constat.
      const running = goal.start_date <= journal.today && goal.end_date >= journal.today;
      const reachedAt = at ?? (running ? new Date().toISOString() : null);
      return { current: reachedAt ? 1 : 0, percent: reachedAt ? 100 : 99, reachedAt };
    }

    case "free":
      return { current: 0, percent: 0, reachedAt: null };
  }
}

/** Les tempos notes sur le morceau ou l'exercice vise, du plus ancien au plus recent. */
function tempoPoints(goal: MeasuredGoal, journal: GoalJournal): { at: string; bpm: number }[] {
  const points =
    goal.kind === "tempo"
      ? journal.sessions
          .filter((s) => s.song_id === goal.song_id && s.bpm_achieved && (s.instrument ?? journal.primaryInstrument) === goal.instrument)
          .map((s) => ({ at: s.practiced_at, bpm: s.bpm_achieved! }))
      : journal.exercises.filter((e) => e.exercise_id === goal.exercise_id).map((e) => ({ at: e.practiced_at, bpm: e.bpm }));
  return points.sort((a, b) => a.at.localeCompare(b.at));
}

/** En avance ou en retard (Pro). `null` : on ne peut pas encore le dire. */
export type GoalPace = "ahead" | "behind" | null;

/**
 * Tempo : l'allure des 4 dernieres semaines, comme sur la fiche du morceau.
 * Le reste : la part faite contre la part de la periode deja ecoulee.
 */
export function goalPace(goal: MeasuredGoal, measure: GoalMeasure, journal: GoalJournal): GoalPace {
  if (goal.kind === "free" || goal.kind === "song") return null;
  if (isTempoKind(goal.kind)) {
    const points = tempoPoints(goal, journal).map((p) => ({ date: parisDay(p.at), bpm: p.bpm }));
    const { status } = projectTempoGoal(points, goal.target_value, goal.end_date, journal.today);
    return status === "onTrack" ? "ahead" : status === "behind" ? "behind" : null;
  }
  const total = periodDays({ start: goal.start_date, end: goal.end_date });
  const elapsed = dayNumber(journal.today) - dayNumber(goal.start_date);
  // Les jours termines : aujourd'hui n'est pas encore perdu.
  return measure.current / goal.target_value >= elapsed / total ? "ahead" : "behind";
}
