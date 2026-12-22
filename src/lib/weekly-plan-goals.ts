/**
 * Ce que les objectifs personnels demandent cette semaine.
 *
 * « 100 h en 2027 » devient la part de la semaine : ce qui reste, divise par
 * les semaines qui restent. Le plan du lundi s'en sert d'abord, puis complete
 * avec ses propres idees. Module pur.
 */

import { dayNumber } from "@/lib/streak";
import type { GoalKind } from "@/types";

export interface PlannableGoal {
  kind: GoalKind;
  target_value: number;
  current: number;
  end_date: string;
  /** null : tous les instruments. Le plan ne compte pas instrument par instrument. */
  instrument: string | null;
  song_id: string | null;
}

export interface WeekContext {
  weekStart: string;
  lastWeekMinutes: number;
  /** Deja joue depuis lundi (plan regenere en cours de semaine). */
  weekMinutes: number;
  weekDays: number;
  /** Meilleur tempo et tempo vise de chaque morceau pas encore maitrise. */
  songs: Map<string, { best: number; target: number | null }>;
}

export interface GoalShare<G> {
  goal: G;
  kind: "tempo" | "mastery" | "minutes" | "days" | "cover";
  target: number;
  baseline: number;
}

/** La marche de tempo d'une semaine. */
const TEMPO_STEP = 8;

export function weeklyShares<G extends PlannableGoal>(goals: G[], week: WeekContext, max = 3): GoalShare<G>[] {
  const shares: GoalShare<G>[] = [];
  const songs = new Set<string>();
  const taken = (kind: GoalShare<G>["kind"]) => shares.some((s) => s.kind === kind);
  const add = (share: GoalShare<G>) => shares.push(share);

  // Ce qui finit le plus tot passe d'abord.
  for (const goal of [...goals].sort((a, b) => a.end_date.localeCompare(b.end_date))) {
    if (shares.length >= max) break;
    const daysLeft = dayNumber(goal.end_date) - dayNumber(week.weekStart) + 1;
    if (daysLeft <= 0) continue;
    const weeks = Math.max(1, daysLeft / 7);
    const left = goal.target_value - goal.current;
    if (left <= 0 && goal.kind !== "song") continue;

    switch (goal.kind) {
      case "tempo":
      case "song": {
        const song = goal.song_id ? week.songs.get(goal.song_id) : undefined;
        if (!goal.song_id || !song || songs.has(goal.song_id)) break;
        const target = goal.kind === "tempo" ? goal.target_value : song.target;
        if (target && song.best < target) {
          const step = song.best > 0 ? Math.min(target, song.best + TEMPO_STEP) : target;
          add({ goal, kind: "tempo", target: step, baseline: song.best });
          songs.add(goal.song_id);
        } else if (goal.kind === "song" && target) {
          // Au tempo : il ne reste qu'a le declarer maitrise.
          add({ goal, kind: "mastery", target: 1, baseline: 0 });
          songs.add(goal.song_id);
        }
        break;
      }
      case "minutes": {
        if (goal.instrument || taken("minutes")) break;
        const share = Math.ceil((left + week.weekMinutes) / weeks / 15) * 15;
        // Un gros retard ne se rattrape pas en une semaine.
        const ceiling = Math.max(180, Math.ceil((week.lastWeekMinutes * 1.5) / 15) * 15);
        add({ goal, kind: "minutes", target: Math.max(15, Math.min(share, ceiling)), baseline: 0 });
        break;
      }
      case "days":
      case "sessions": {
        if (goal.instrument || taken("days")) break;
        const share = Math.ceil((left + week.weekDays) / weeks);
        add({ goal, kind: "days", target: Math.max(1, Math.min(share, 6, daysLeft)), baseline: 0 });
        break;
      }
      case "covers":
        // Pas chaque semaine : quand il en faut environ une par mois, ou plus.
        if (!taken("cover") && weeks <= left * 4) add({ goal, kind: "cover", target: 1, baseline: 0 });
        break;
      default:
        // BPM gagnes, morceaux maitrises, exercice, libre : pas de part hebdomadaire honnete.
        break;
    }
  }
  return shares;
}
