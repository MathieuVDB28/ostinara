/**
 * Les bilans de la semaine et du mois : leurs bornes, quand ils sont prets,
 * quand l'accueil les met en avant, et leurs ecrans.
 *
 * - Semaine : cle = son lundi (YYYY-MM-DD). Prete le dimanche (push a 19 h,
 *   heure de Paris), mise en avant jusqu'au mardi.
 * - Mois : cle = YYYY-MM. Pret le 1er du mois suivant (push a 10 h), mis en
 *   avant la premiere semaine. Reserve a Pro et Band.
 *
 * Les chiffres viennent de buildYearRecap (lib/year-recap.ts) sur la
 * periode : un bilan, quelle que soit sa duree, se compte de la meme facon.
 */

import { mondayOf, parisDay, shiftDay } from "@/lib/streak";
import type { GoalView } from "@/lib/goals-server";
import type { YearRecap } from "@/lib/year-recap";
import type { Instrument } from "@/types";

export type PeriodKind = "week" | "month";

export const WEEK_PUSH_HOUR = 19;
export const MONTH_PUSH_HOUR = 10;

/** Minuit a Paris, en ISO (gere l'heure d'ete). */
export function parisMidnight(day: string): string {
  const guess = new Date(`${day}T00:00:00Z`);
  const offset = parisOffsetMinutes(guess);
  return new Date(guess.getTime() - offset * 60_000).toISOString();
}

function parisOffsetMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Paris",
    timeZoneName: "shortOffset",
  }).formatToParts(date);
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+1";
  const match = name.match(/GMT([+-]\d+)(?::(\d+))?/);
  if (!match) return 60;
  const hours = Number(match[1]);
  return hours * 60 + Math.sign(hours) * Number(match[2] ?? 0);
}

/** L'heure qu'il est a Paris (0-23). */
export function parisHour(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(now));
}

export function isValidKey(kind: PeriodKind, key: string): boolean {
  if (kind === "month") return /^\d{4}-(0[1-9]|1[0-2])$/.test(key);
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && mondayOf(key) === key;
}

/** Premier et dernier jour de la periode (inclus). */
export function periodDays(kind: PeriodKind, key: string): { first: string; last: string } {
  if (kind === "week") return { first: key, last: shiftDay(key, 6) };
  const first = `${key}-01`;
  const nextMonth = nextMonthKey(key);
  return { first, last: shiftDay(`${nextMonth}-01`, -1) };
}

function nextMonthKey(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

export function previousKey(kind: PeriodKind, key: string): string {
  if (kind === "week") return shiftDay(key, -7);
  const [y, m] = key.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** Le jour ou le bilan est pret (dimanche pour la semaine, le 1er suivant pour le mois). */
export function readyOn(kind: PeriodKind, key: string): string {
  return kind === "week" ? shiftDay(key, 6) : `${nextMonthKey(key)}-01`;
}

/** Le dernier bilan pret a cette date. */
export function latestKey(kind: PeriodKind, today: string = parisDay()): string {
  if (kind === "week") {
    const monday = mondayOf(today);
    return today === shiftDay(monday, 6) ? monday : shiftDay(monday, -7);
  }
  return previousKey("month", today.slice(0, 7));
}

export function isReady(kind: PeriodKind, key: string, today: string = parisDay()): boolean {
  return today >= readyOn(kind, key);
}

/** L'accueil le met en avant : la semaine jusqu'au mardi, le mois la premiere semaine. */
export function isFeatured(kind: PeriodKind, key: string, today: string = parisDay()): boolean {
  const ready = readyOn(kind, key);
  return today >= ready && today <= shiftDay(ready, kind === "week" ? 2 : 6);
}

export type PeriodScreen = "intro" | "time" | "progress" | "song" | "songs" | "goals" | "badges" | "end";

export function periodScreens(recap: YearRecap, kind: PeriodKind, songs: PeriodSong[], goalCount = 0): PeriodScreen[] {
  const screens: PeriodScreen[] = ["intro", "time"];
  if (recap.progress.bpmGained > 0 || recap.mastered.count > 0) screens.push("progress");
  if (recap.songOfYear) screens.push("song");
  if (kind === "month" && songs.length > 1) screens.push("songs");
  // La semaine a deja son plan : les objectifs sont pour le mois.
  if (kind === "month" && goalCount > 0) screens.push("goals");
  if (recap.badges.count > 0) screens.push("badges");
  screens.push("end");
  return screens;
}

/** Un morceau de la periode : temps passe, tempo du debut et meilleur tempo. */
export interface PeriodSong {
  id: string;
  title: string;
  artist: string | null;
  cover_url: string | null;
  minutes: number;
  firstBpm: number | null;
  bestBpm: number | null;
}

export function periodSongs(
  sessions: { song_id: string | null; duration_minutes: number; bpm_achieved: number | null; practiced_at: string }[],
  songs: Map<string, { id: string; title: string; artist: string | null; cover_url: string | null }>
): PeriodSong[] {
  const bySong = new Map<string, PeriodSong>();
  const ordered = [...sessions].sort((a, b) => a.practiced_at.localeCompare(b.practiced_at));
  for (const s of ordered) {
    if (!s.song_id) continue;
    const song = songs.get(s.song_id);
    if (!song) continue;
    const row = bySong.get(s.song_id) ?? { ...song, minutes: 0, firstBpm: null, bestBpm: null };
    row.minutes += s.duration_minutes;
    if (s.bpm_achieved) {
      if (row.firstBpm === null) row.firstBpm = s.bpm_achieved;
      row.bestBpm = Math.max(row.bestBpm ?? 0, s.bpm_achieved);
    }
    bySong.set(s.song_id, row);
  }
  return [...bySong.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 6);
}

export interface PeriodRecapResult {
  kind: PeriodKind;
  key: string;
  first: string;
  last: string;
  recap: YearRecap;
  previous: { minutes: number; sessions: number };
  songs: PeriodSong[];
  /** Objectifs atteints ou termines dans le mois. */
  goals: GoalView[];
  primaryInstrument: Instrument;
}
