/**
 * Le bilan de fin de session, en nombres : ce que la session vient de
 * faire bouger (records, semaine, serie, badge) et la suite proposee.
 *
 * Ce module ne lit pas la base : la Server Action
 * (lib/actions/session-debrief.ts) lui passe les lignes. Importable cote
 * client comme cote serveur.
 */

import type { SessionGoalGain } from "@/lib/goals-server";
import type { BadgeStatus } from "@/lib/badges/catalog";
import { BADGES_BY_ID } from "@/lib/badges/catalog";
import type { LevelInfo } from "@/lib/level";
import type { Instrument } from "@/types";

/** Un tempo de la session, compare au meilleur d'avant. */
export interface DebriefTempo {
  kind: "song" | "exercise";
  /** Id du morceau, ou de l'exercice (sinon son nom). */
  id: string;
  title: string;
  subtitle: string | null;
  cover_url: string | null;
  bpm: number;
  /** Meilleur tempo avant cette session, null si c'est le premier. */
  previous: number | null;
  /** Tempo vise du morceau, s'il est connu. */
  target: number | null;
}

export interface SessionDebrief {
  sessionKey: string;
  practicedAt: string;
  minutes: number;
  songCount: number;
  exerciseCount: number;
  instrument: Instrument;
  /** Records battus (tempo au-dessus du meilleur d'avant), le plus gros gain d'abord. */
  records: DebriefTempo[];
  /** Les autres tempos notes : stables, en retrait ou premiers. */
  others: DebriefTempo[];
  /** La courbe du premier record (Pro / Band) : un point par jour, les derniers. */
  curve: { title: string; target: number | null; points: { day: string; bpm: number }[] } | null;
  isPaid: boolean;
  week: { minutes: number; added: number; goal: number | null; lastWeek: number };
  streak: { current: number; before: number; longest: number };
  /** Le niveau de l'instrument de la session, avant et apres elle (lib/level.ts). */
  level: { before: LevelInfo; after: LevelInfo; gained: number } | null;
  /** Les objectifs que la session a fait avancer (lib/goals-server.ts). */
  goals: SessionGoalGain[];
  /** Le badge a paliers le plus proche de son prochain niveau. */
  badge: { id: string; level: number; value: number; next: number } | null;
  /** La suite proposee pour la prochaine fois. */
  suggestion: DebriefSuggestion;
  /** Le morceau dont garder une prise (le premier record, sinon le plus joue). */
  takeSong: { id: string; title: string; bpm: number | null; moment: "start" | "end" | "record" } | null;
  /** Ce que la session planifiee de demain reprendrait. */
  plan: { title: string; minutes: number; songId: string | null; songTitle: string | null; songArtist: string | null; songCover: string | null; bpm: number | null } | null;
}

export type DebriefSuggestion =
  | { kind: "raise"; title: string; bpm: number; target: number | null }
  | { kind: "targetReached"; title: string }
  | { kind: "noteTempo"; title: string }
  | { kind: "keepGoing" };

/** Le gain d'un record, 0 si ce n'en est pas un. */
export function tempoGain(tempo: DebriefTempo): number {
  return tempo.previous !== null && tempo.bpm > tempo.previous ? tempo.bpm - tempo.previous : 0;
}

/** De combien monter la prochaine fois : par petites marches, plus grandes loin du but. */
export function nextStep(bpm: number, target: number | null): number {
  const gap = target ? target - bpm : null;
  const step = gap !== null && gap > 20 ? 4 : 2;
  return target ? Math.min(bpm + step, target) : bpm + step;
}

export function pickSuggestion(tempos: DebriefTempo[], songTitles: string[]): DebriefSuggestion {
  const songs = tempos.filter((t) => t.kind === "song");
  const focus = [...songs].sort((a, b) => tempoGain(b) - tempoGain(a))[0] ?? tempos[0];
  if (focus) {
    const best = Math.max(focus.bpm, focus.previous ?? 0);
    if (focus.target && best >= focus.target) return { kind: "targetReached", title: focus.title };
    return { kind: "raise", title: focus.title, bpm: nextStep(best, focus.target), target: focus.target };
  }
  if (songTitles[0]) return { kind: "noteTempo", title: songTitles[0] };
  return { kind: "keepGoing" };
}

/** Le badge a paliers le plus avance vers son prochain niveau (au moins a moitie). */
export function closestBadge(statuses: BadgeStatus[]): SessionDebrief["badge"] {
  let best: SessionDebrief["badge"] = null;
  let bestRatio = 0;
  for (const s of statuses) {
    const def = BADGES_BY_ID[s.id];
    if (!def || def.kind !== "tiered" || s.next === null || s.value === null) continue;
    if (s.value >= s.next) continue;
    const ratio = s.value / s.next;
    if (ratio >= 0.5 && ratio > bestRatio) {
      bestRatio = ratio;
      best = { id: s.id, level: s.level + 1, value: s.value, next: s.next };
    }
  }
  return best;
}
