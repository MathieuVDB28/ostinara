import { createHash, timingSafeEqual } from "node:crypto";
import { mondayOf, parisDay, shiftDay } from "@/lib/streak";
import { fromWallTime, DEFAULT_TIME_ZONE } from "@/lib/time-zone";
import type { WeeklyGoal } from "@/types";

/**
 * Le widget iOS de l'ecran d'accueil : module pur, sans Supabase, pour que la
 * route ne fasse que lire la base et assembler.
 */

/**
 * Jeton recu contre jeton attendu, en temps constant. On compare les
 * empreintes SHA-256 : meme longueur des deux cotes, donc ni exception de
 * `timingSafeEqual` ni fuite de la longueur du jeton attendu.
 */
export function isValidWidgetToken(header: string | null, expected: string | undefined): boolean {
  if (!expected) return false;
  const match = header?.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(match[1].trim()), digest(expected));
}

export interface WidgetWeek {
  /** Lundi, YYYY-MM-DD (Paris). */
  start: string;
  /** Dimanche, YYYY-MM-DD (Paris). */
  end: string;
  /** Lundi 00:00 a Paris. */
  from: Date;
  /** Lundi suivant 00:00 a Paris (exclu). */
  until: Date;
}

/** La semaine en cours, du lundi au dimanche, a l'heure de Paris. */
export function parisWeek(now: Date = new Date()): WidgetWeek {
  const start = mondayOf(parisDay(now));
  const next = shiftDay(start, 7);
  const midnight = (day: string) => {
    const [year, month, date] = day.split("-").map(Number);
    return fromWallTime({ year, month, day: date, hour: 0, minute: 0 }, DEFAULT_TIME_ZONE);
  };
  return { start, end: shiftDay(start, 6), from: midnight(start), until: midnight(next) };
}

/**
 * Meme formule que la barre du plan de la semaine (`percentOf`) : un objectif
 * de tempo part du meilleur tempo connu le lundi. Rendu entre 0 et 1, deux
 * decimales.
 */
export function goalProgress(goal: Pick<WeeklyGoal, "kind" | "target_value" | "baseline_value">, current: number): number {
  const target = goal.target_value ?? 1;
  const baseline = goal.kind === "tempo" ? goal.baseline_value ?? 0 : 0;
  const span = Math.max(1, target - baseline);
  const ratio = Math.min(1, Math.max(0, (current - baseline) / span));
  return Math.round(ratio * 100) / 100;
}

/** FNV-1a 32 bits : stable d'une version de Node a l'autre, contrairement a un hash maison sur `Math`. */
function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Le morceau du jour : meme choix toute la journee (jour de Paris), un autre
 * le lendemain. Les morceaux sont tries par id pour que l'ordre de lecture de
 * la base ne change rien.
 */
export function pickSongOfTheDay<T extends { id: string }>(songs: T[], day: string): T | null {
  if (songs.length === 0) return null;
  const sorted = [...songs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return sorted[fnv1a(day) % sorted.length];
}
