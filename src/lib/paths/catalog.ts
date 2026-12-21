/**
 * Les parcours guides : des programmes de quelques semaines, 5 seances par
 * semaine, batis sur les exercices systeme (retrouves par `system_key`,
 * migration 20261211_guided_paths).
 *
 * Une seance = les exercices de sa semaine, chacun a son tempo et sa duree.
 * Apres les semaines viennent les jours de bilan : les exercices de la
 * derniere semaine a son tempo, puis une prise d'arrivee.
 *
 * Les textes (nom, accroche, titres des semaines, notes) sont dans
 * messages/<langue>/paths.json, sous `catalog.<id>`.
 */

import type { Instrument } from "@/types";

export const SESSIONS_PER_WEEK = 5;

export interface PathItem {
  /** exercises.system_key */
  key: string;
  bpm: number;
  minutes: number;
}

export interface PathWeek {
  items: PathItem[];
  /** Une consigne en plus (catalog.<id>.weeks.<n>.note), hors exercices. */
  note?: boolean;
}

export interface PathDef {
  id: string;
  /** null : pour tous les instruments. */
  instrument: Instrument | null;
  weeks: PathWeek[];
  /** Jours de bilan apres les semaines. */
  finalDays: number;
}

export const PATHS: PathDef[] = [
  {
    id: "guitar-first-solo",
    instrument: "guitar",
    finalDays: 2,
    weeks: [
      { items: [{ key: "guitar-pentatonic", bpm: 60, minutes: 10 }, { key: "guitar-alternate-picking", bpm: 60, minutes: 5 }, { key: "guitar-hammer-pull", bpm: 60, minutes: 5 }] },
      { items: [{ key: "guitar-pentatonic", bpm: 70, minutes: 10 }, { key: "guitar-alternate-picking", bpm: 75, minutes: 5 }, { key: "guitar-hammer-pull", bpm: 70, minutes: 5 }] },
      { items: [{ key: "guitar-pentatonic", bpm: 80, minutes: 10 }, { key: "guitar-bends", bpm: 50, minutes: 5 }, { key: "guitar-hammer-pull", bpm: 80, minutes: 5 }] },
      { items: [{ key: "guitar-pentatonic", bpm: 90, minutes: 10 }, { key: "guitar-bends", bpm: 60, minutes: 5 }], note: true },
    ],
  },
  {
    id: "bass-groove-basics",
    instrument: "bass",
    finalDays: 1,
    weeks: [
      { items: [{ key: "bass-root-eighths", bpm: 70, minutes: 10 }, { key: "bass-finger-alternation", bpm: 60, minutes: 5 }, { key: "all-click-2-4", bpm: 60, minutes: 5 }] },
      { items: [{ key: "bass-root-fifth-octave", bpm: 70, minutes: 10 }, { key: "bass-finger-alternation", bpm: 75, minutes: 5 }, { key: "bass-root-eighths", bpm: 85, minutes: 5 }] },
      { items: [{ key: "bass-pentatonic", bpm: 70, minutes: 8 }, { key: "bass-root-fifth-octave", bpm: 85, minutes: 7 }, { key: "all-click-2-4", bpm: 75, minutes: 5 }] },
      { items: [{ key: "bass-ghost-notes", bpm: 70, minutes: 8 }, { key: "bass-root-fifth-octave", bpm: 95, minutes: 7 }, { key: "bass-pentatonic", bpm: 85, minutes: 5 }] },
    ],
  },
  {
    id: "drums-rudiments-groove",
    instrument: "drums",
    finalDays: 1,
    weeks: [
      { items: [{ key: "drums-single-stroke", bpm: 60, minutes: 8 }, { key: "drums-double-stroke", bpm: 50, minutes: 7 }, { key: "all-subdivisions", bpm: 60, minutes: 5 }] },
      { items: [{ key: "drums-rock-groove", bpm: 70, minutes: 10 }, { key: "drums-single-stroke", bpm: 75, minutes: 5 }, { key: "drums-double-stroke", bpm: 60, minutes: 5 }] },
      { items: [{ key: "drums-paradiddle", bpm: 60, minutes: 8 }, { key: "drums-rock-groove", bpm: 85, minutes: 7 }, { key: "all-click-2-4", bpm: 70, minutes: 5 }] },
      { items: [{ key: "drums-rock-groove", bpm: 100, minutes: 8 }, { key: "drums-paradiddle", bpm: 75, minutes: 7 }, { key: "all-silent-bars", bpm: 60, minutes: 5 }] },
    ],
  },
  {
    id: "keys-hands-independence",
    instrument: "keys",
    finalDays: 1,
    weeks: [
      { items: [{ key: "keys-c-major", bpm: 60, minutes: 8 }, { key: "keys-hanon-1", bpm: 60, minutes: 7 }, { key: "keys-sight-reading", bpm: 50, minutes: 5 }] },
      { items: [{ key: "keys-c-major", bpm: 70, minutes: 8 }, { key: "keys-hanon-1", bpm: 70, minutes: 7 }, { key: "keys-triads", bpm: 60, minutes: 5 }] },
      { items: [{ key: "keys-octave-bass", bpm: 60, minutes: 8 }, { key: "keys-triads", bpm: 70, minutes: 7 }, { key: "keys-hanon-1", bpm: 80, minutes: 5 }] },
      { items: [{ key: "keys-octave-bass", bpm: 75, minutes: 8 }, { key: "keys-c-major", bpm: 90, minutes: 7 }, { key: "keys-sight-reading", bpm: 60, minutes: 5 }] },
    ],
  },
  {
    id: "all-solid-tempo",
    instrument: null,
    finalDays: 1,
    weeks: [
      { items: [{ key: "all-subdivisions", bpm: 60, minutes: 8 }, { key: "all-click-2-4", bpm: 60, minutes: 7 }] },
      { items: [{ key: "all-click-2-4", bpm: 70, minutes: 8 }, { key: "all-subdivisions", bpm: 75, minutes: 7 }] },
      { items: [{ key: "all-silent-bars", bpm: 70, minutes: 8 }, { key: "all-click-2-4", bpm: 90, minutes: 7 }] },
    ],
  },
];

export const PATHS_BY_ID: Record<string, PathDef | undefined> = Object.fromEntries(PATHS.map((p) => [p.id, p]));

/** Le nombre de seances du parcours (semaines + bilan). */
export function pathLength(path: PathDef): number {
  return path.weeks.length * SESSIONS_PER_WEEK + path.finalDays;
}

/**
 * La seance du jour `day` (1 a pathLength) : sa semaine (0..), ses
 * exercices, et si c'est un jour de bilan.
 */
export function pathSession(path: PathDef, day: number): { week: number; items: PathItem[]; final: boolean; note: boolean } {
  const regular = path.weeks.length * SESSIONS_PER_WEEK;
  if (day > regular) {
    const last = path.weeks[path.weeks.length - 1];
    return { week: path.weeks.length - 1, items: last.items, final: true, note: Boolean(last.note) };
  }
  const week = Math.floor((day - 1) / SESSIONS_PER_WEEK);
  return { week, items: path.weeks[week].items, final: false, note: Boolean(path.weeks[week].note) };
}

/** Toutes les cles d'exercices d'un parcours. */
export function pathKeys(path: PathDef): string[] {
  return [...new Set(path.weeks.flatMap((w) => w.items.map((i) => i.key)))];
}

export function sessionMinutes(items: PathItem[]): number {
  return items.reduce((sum, i) => sum + i.minutes, 0);
}
