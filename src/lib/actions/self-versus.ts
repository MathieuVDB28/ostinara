"use server";

import { getAuthenticatedUser } from "@/lib/supabase/server";
import { loadRecap } from "@/lib/recap-data";
import { parisMidnight } from "@/lib/period-recap";
import { parisDay, shiftDay } from "@/lib/streak";

/**
 * « Toi contre toi » : ton mois en cours face au mois dernier, arrete au
 * meme jour (le 21 decembre contre le 21 novembre). Memes comptes que les
 * bilans (buildYearRecap via loadRecap). Gratuit.
 */

export interface SelfVersusFigures {
  minutes: number;
  sessions: number;
  days: number;
  bpmGained: number;
  mastered: number;
  longestStreak: number;
}

export interface SelfVersus {
  /** Le mois en cours (YYYY-MM) et le mois compare. */
  month: string;
  previousMonth: string;
  /** Jour du mois ou s'arrete la comparaison. */
  day: number;
  current: SelfVersusFigures;
  previous: SelfVersusFigures;
}

function figures(recap: Awaited<ReturnType<typeof loadRecap>>["recap"]): SelfVersusFigures {
  return {
    minutes: recap.practice.minutes,
    sessions: recap.practice.sessions,
    days: recap.practice.days,
    bpmGained: recap.progress.bpmGained,
    mastered: recap.mastered.count,
    longestStreak: recap.practice.longestStreak?.days ?? 0,
  };
}

export async function getSelfVersus(): Promise<SelfVersus | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  const today = parisDay();
  const month = today.slice(0, 7);
  const day = Number(today.slice(8, 10));
  const monthStart = `${month}-01`;
  const lastMonthEnd = shiftDay(monthStart, -1);
  const previousMonth = lastMonthEnd.slice(0, 7);
  // Meme jour le mois dernier, borne a sa fin (le 31 mars contre le 28 fevrier).
  const previousLast = `${previousMonth}-${String(Math.min(day, Number(lastMonthEnd.slice(8, 10)))).padStart(2, "0")}`;

  const range = (first: string, last: string) => ({
    start: parisMidnight(first),
    end: parisMidnight(shiftDay(last, 1)),
    firstDay: first,
    lastDay: last,
    year: Number(first.slice(0, 4)),
  });

  const [current, previous] = await Promise.all([
    loadRecap(user.id, range(monthStart, today)),
    loadRecap(user.id, range(`${previousMonth}-01`, previousLast)),
  ]);

  return {
    month,
    previousMonth,
    day,
    current: figures(current.recap),
    previous: figures(previous.recap),
  };
}
