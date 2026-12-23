/**
 * Les parcours guides : des programmes de quelques semaines, 5 seances par
 * semaine, batis sur les exercices systeme (retrouves par `system_key`,
 * migrations 20261211_guided_paths et 20261217_paths_levels).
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
  /** 1 a 3 : les niveaux 2 et 3 se commencent librement, le precedent n'est que conseille. */
  level: 1 | 2 | 3;
  weeks: PathWeek[];
  /** Jours de bilan apres les semaines. */
  finalDays: number;
}

export const PATHS: PathDef[] = [
  {
    id: "guitar-first-solo",
    instrument: "guitar",
    level: 1,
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
    level: 1,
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
    level: 1,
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
    level: 1,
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
    level: 1,
    finalDays: 1,
    weeks: [
      { items: [{ key: "all-subdivisions", bpm: 60, minutes: 8 }, { key: "all-click-2-4", bpm: 60, minutes: 7 }] },
      { items: [{ key: "all-click-2-4", bpm: 70, minutes: 8 }, { key: "all-subdivisions", bpm: 75, minutes: 7 }] },
      { items: [{ key: "all-silent-bars", bpm: 70, minutes: 8 }, { key: "all-click-2-4", bpm: 90, minutes: 7 }] },
    ],
  },
  {
    id: "guitar-solid-rhythm",
    instrument: "guitar",
    level: 2,
    finalDays: 2,
    weeks: [
      { items: [{ key: "guitar-open-chords", bpm: 60, minutes: 8 }, { key: "guitar-strumming", bpm: 70, minutes: 10 }, { key: "guitar-palm-mute", bpm: 70, minutes: 7 }] },
      { items: [{ key: "guitar-barre-chords", bpm: 45, minutes: 10 }, { key: "guitar-strumming", bpm: 80, minutes: 8 }, { key: "guitar-palm-mute", bpm: 80, minutes: 7 }] },
      { items: [{ key: "guitar-barre-chords", bpm: 55, minutes: 10 }, { key: "guitar-palm-mute", bpm: 90, minutes: 8 }, { key: "all-click-2-4", bpm: 70, minutes: 7 }] },
      { items: [{ key: "guitar-funk-ghost", bpm: 60, minutes: 10 }, { key: "guitar-barre-chords", bpm: 65, minutes: 8 }, { key: "guitar-strumming", bpm: 90, minutes: 7 }] },
      { items: [{ key: "guitar-funk-ghost", bpm: 70, minutes: 10 }, { key: "guitar-barre-chords", bpm: 70, minutes: 8 }, { key: "guitar-palm-mute", bpm: 100, minutes: 7 }], note: true },
    ],
  },
  {
    id: "guitar-whole-neck-solo",
    instrument: "guitar",
    level: 3,
    finalDays: 2,
    weeks: [
      { items: [{ key: "guitar-penta-positions", bpm: 60, minutes: 12 }, { key: "guitar-alternate-picking", bpm: 85, minutes: 8 }, { key: "guitar-bends", bpm: 60, minutes: 10 }] },
      { items: [{ key: "guitar-penta-positions", bpm: 70, minutes: 12 }, { key: "guitar-major-3-octaves", bpm: 70, minutes: 10 }, { key: "guitar-alternate-picking", bpm: 90, minutes: 8 }] },
      { items: [{ key: "guitar-economy-picking", bpm: 70, minutes: 10 }, { key: "guitar-major-3-octaves", bpm: 80, minutes: 10 }, { key: "guitar-penta-positions", bpm: 80, minutes: 10 }] },
      { items: [{ key: "guitar-chord-tones", bpm: 60, minutes: 12 }, { key: "guitar-economy-picking", bpm: 80, minutes: 8 }, { key: "guitar-bends", bpm: 65, minutes: 10 }] },
      { items: [{ key: "guitar-sweep", bpm: 50, minutes: 10 }, { key: "guitar-chord-tones", bpm: 70, minutes: 12 }, { key: "guitar-major-3-octaves", bpm: 90, minutes: 8 }] },
      { items: [{ key: "guitar-chord-tones", bpm: 80, minutes: 12 }, { key: "guitar-penta-positions", bpm: 90, minutes: 10 }, { key: "guitar-sweep", bpm: 60, minutes: 8 }], note: true },
    ],
  },
  {
    id: "bass-chord-lines",
    instrument: "bass",
    level: 2,
    finalDays: 2,
    weeks: [
      { items: [{ key: "bass-major-2-octaves", bpm: 70, minutes: 8 }, { key: "bass-arpeggios", bpm: 60, minutes: 10 }, { key: "bass-finger-alternation", bpm: 85, minutes: 7 }] },
      { items: [{ key: "bass-arpeggios", bpm: 70, minutes: 10 }, { key: "bass-major-2-octaves", bpm: 80, minutes: 8 }, { key: "bass-root-fifth-octave", bpm: 100, minutes: 7 }] },
      { items: [{ key: "bass-chromatic-approach", bpm: 60, minutes: 10 }, { key: "bass-arpeggios", bpm: 80, minutes: 8 }, { key: "all-click-2-4", bpm: 80, minutes: 7 }] },
      { items: [{ key: "bass-walking-blues", bpm: 70, minutes: 12 }, { key: "bass-chromatic-approach", bpm: 70, minutes: 8 }, { key: "bass-major-2-octaves", bpm: 90, minutes: 5 }] },
      { items: [{ key: "bass-walking-blues", bpm: 85, minutes: 12 }, { key: "bass-chromatic-approach", bpm: 80, minutes: 8 }, { key: "bass-arpeggios", bpm: 90, minutes: 5 }] },
    ],
  },
  {
    id: "bass-slap-funk",
    instrument: "bass",
    level: 3,
    finalDays: 2,
    weeks: [
      { items: [{ key: "bass-slap", bpm: 60, minutes: 12 }, { key: "bass-finger-alternation", bpm: 90, minutes: 8 }, { key: "bass-ghost-notes", bpm: 75, minutes: 10 }] },
      { items: [{ key: "bass-slap", bpm: 70, minutes: 12 }, { key: "bass-ghost-notes", bpm: 80, minutes: 10 }, { key: "all-click-2-4", bpm: 85, minutes: 8 }] },
      { items: [{ key: "bass-funk-syncopation", bpm: 65, minutes: 12 }, { key: "bass-slap", bpm: 75, minutes: 10 }, { key: "bass-finger-alternation", bpm: 95, minutes: 8 }] },
      { items: [{ key: "bass-slap-sixteenths", bpm: 55, minutes: 12 }, { key: "bass-funk-syncopation", bpm: 75, minutes: 10 }, { key: "all-silent-bars", bpm: 75, minutes: 8 }] },
      { items: [{ key: "bass-slap-sixteenths", bpm: 65, minutes: 12 }, { key: "bass-ghost-notes", bpm: 85, minutes: 10 }, { key: "bass-funk-syncopation", bpm: 80, minutes: 8 }] },
      { items: [{ key: "bass-slap-sixteenths", bpm: 70, minutes: 12 }, { key: "bass-funk-syncopation", bpm: 85, minutes: 10 }, { key: "all-silent-bars", bpm: 85, minutes: 8 }] },
    ],
  },
  {
    id: "drums-grooves-fills",
    instrument: "drums",
    level: 2,
    finalDays: 2,
    weeks: [
      { items: [{ key: "drums-tom-fills", bpm: 65, minutes: 10 }, { key: "drums-paradiddle", bpm: 80, minutes: 8 }, { key: "drums-double-stroke", bpm: 65, minutes: 7 }] },
      { items: [{ key: "drums-free-kick", bpm: 60, minutes: 10 }, { key: "drums-tom-fills", bpm: 75, minutes: 8 }, { key: "drums-flam", bpm: 50, minutes: 7 }] },
      { items: [{ key: "drums-shuffle", bpm: 60, minutes: 10 }, { key: "drums-free-kick", bpm: 70, minutes: 8 }, { key: "drums-paradiddle", bpm: 85, minutes: 7 }] },
      { items: [{ key: "drums-ghost-notes", bpm: 60, minutes: 10 }, { key: "drums-shuffle", bpm: 70, minutes: 8 }, { key: "drums-tom-fills", bpm: 85, minutes: 7 }] },
      { items: [{ key: "drums-ghost-notes", bpm: 70, minutes: 10 }, { key: "drums-free-kick", bpm: 80, minutes: 8 }, { key: "drums-shuffle", bpm: 80, minutes: 7 }] },
    ],
  },
  {
    id: "drums-linear-speed",
    instrument: "drums",
    level: 3,
    finalDays: 2,
    weeks: [
      { items: [{ key: "drums-single-stroke", bpm: 85, minutes: 10 }, { key: "drums-double-stroke", bpm: 70, minutes: 10 }, { key: "drums-ghost-notes", bpm: 75, minutes: 10 }] },
      { items: [{ key: "drums-sixteenth-hats", bpm: 60, minutes: 12 }, { key: "drums-single-stroke", bpm: 95, minutes: 10 }, { key: "drums-double-stroke", bpm: 75, minutes: 8 }] },
      { items: [{ key: "drums-linear", bpm: 55, minutes: 12 }, { key: "drums-sixteenth-hats", bpm: 70, minutes: 10 }, { key: "drums-flam", bpm: 60, minutes: 8 }] },
      { items: [{ key: "drums-triplet-fills", bpm: 60, minutes: 12 }, { key: "drums-linear", bpm: 65, minutes: 10 }, { key: "drums-double-stroke", bpm: 80, minutes: 8 }] },
      { items: [{ key: "drums-linear", bpm: 70, minutes: 12 }, { key: "drums-triplet-fills", bpm: 70, minutes: 10 }, { key: "drums-ghost-notes", bpm: 80, minutes: 8 }] },
      { items: [{ key: "drums-linear", bpm: 80, minutes: 12 }, { key: "drums-sixteenth-hats", bpm: 80, minutes: 10 }, { key: "drums-triplet-fills", bpm: 80, minutes: 8 }] },
    ],
  },
  {
    id: "keys-song-accompaniment",
    instrument: "keys",
    level: 2,
    finalDays: 2,
    weeks: [
      { items: [{ key: "keys-inversions", bpm: 55, minutes: 10 }, { key: "keys-triads", bpm: 75, minutes: 8 }, { key: "keys-octave-bass", bpm: 75, minutes: 7 }] },
      { items: [{ key: "keys-inversions", bpm: 65, minutes: 10 }, { key: "keys-circle-of-fifths", bpm: 70, minutes: 8 }, { key: "keys-hanon-1", bpm: 85, minutes: 7 }] },
      { items: [{ key: "keys-broken-chords", bpm: 60, minutes: 10 }, { key: "keys-inversions", bpm: 75, minutes: 8 }, { key: "keys-circle-of-fifths", bpm: 75, minutes: 7 }] },
      { items: [{ key: "keys-broken-chords", bpm: 70, minutes: 10 }, { key: "keys-octave-bass", bpm: 85, minutes: 8 }, { key: "keys-sight-reading", bpm: 65, minutes: 7 }] },
      { items: [{ key: "keys-broken-chords", bpm: 80, minutes: 10 }, { key: "keys-inversions", bpm: 85, minutes: 8 }, { key: "keys-octave-bass", bpm: 90, minutes: 7 }], note: true },
    ],
  },
  {
    id: "keys-blues-jazz",
    instrument: "keys",
    level: 3,
    finalDays: 2,
    weeks: [
      { items: [{ key: "keys-two-five-one", bpm: 60, minutes: 12 }, { key: "keys-circle-of-fifths", bpm: 80, minutes: 10 }, { key: "keys-hanon-1", bpm: 90, minutes: 8 }] },
      { items: [{ key: "keys-two-five-one", bpm: 70, minutes: 12 }, { key: "keys-circle-of-fifths", bpm: 85, minutes: 10 }, { key: "keys-three-two", bpm: 50, minutes: 8 }] },
      { items: [{ key: "keys-swing-comping", bpm: 70, minutes: 12 }, { key: "keys-two-five-one", bpm: 75, minutes: 10 }, { key: "keys-three-two", bpm: 55, minutes: 8 }] },
      { items: [{ key: "keys-blues-scale", bpm: 65, minutes: 12 }, { key: "keys-swing-comping", bpm: 80, minutes: 10 }, { key: "keys-circle-of-fifths", bpm: 90, minutes: 8 }] },
      { items: [{ key: "keys-blues-scale", bpm: 75, minutes: 12 }, { key: "keys-swing-comping", bpm: 90, minutes: 10 }, { key: "keys-three-two", bpm: 60, minutes: 8 }] },
      { items: [{ key: "keys-blues-scale", bpm: 85, minutes: 12 }, { key: "keys-two-five-one", bpm: 85, minutes: 10 }, { key: "keys-swing-comping", bpm: 100, minutes: 8 }], note: true },
    ],
  },
  {
    id: "all-bulletproof-tempo",
    instrument: null,
    level: 2,
    finalDays: 2,
    weeks: [
      { items: [{ key: "all-silent-bars", bpm: 75, minutes: 8 }, { key: "all-offbeats", bpm: 60, minutes: 7 }, { key: "all-subdivisions", bpm: 80, minutes: 5 }] },
      { items: [{ key: "all-offbeats", bpm: 70, minutes: 8 }, { key: "all-silent-bars", bpm: 85, minutes: 7 }, { key: "all-click-2-4", bpm: 100, minutes: 5 }] },
      { items: [{ key: "all-moving-accents", bpm: 60, minutes: 8 }, { key: "all-offbeats", bpm: 80, minutes: 7 }, { key: "all-silent-bars", bpm: 90, minutes: 5 }] },
      { items: [{ key: "all-moving-accents", bpm: 70, minutes: 8 }, { key: "all-silent-bars", bpm: 95, minutes: 7 }, { key: "all-offbeats", bpm: 90, minutes: 5 }] },
    ],
  },
];

export const PATHS_BY_ID: Record<string, PathDef | undefined> = Object.fromEntries(PATHS.map((p) => [p.id, p]));

/** Le parcours du meme instrument, un niveau plus haut (1) ou plus bas (-1). */
export function pathNeighbour(path: PathDef, step: 1 | -1): PathDef | null {
  return PATHS.find((p) => p.instrument === path.instrument && p.level === path.level + step) ?? null;
}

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
