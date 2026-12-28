import { parisDay } from "@/lib/streak";
import type { OfflinePath, OfflinePathItem, QueuedPracticeSession } from "@/types";

export interface OfflinePathState {
  /** La prochaine seance (1 a total) ; null : parcours fini. */
  day: number | null;
  /** Null : la copie ne va pas jusqu'a cette seance. */
  items: OfflinePathItem[] | null;
  todayDone: boolean;
}

/**
 * Ou en est un parcours, sessions en attente comprises. Meme regle qu'en ligne
 * (lib/paths/server) : un jour, a Paris, avec un exercice du parcours vaut une
 * seance. `copiedDay` : le jour ou la copie a ete faite.
 */
export function offlinePathState(
  path: OfflinePath,
  copiedDay: string,
  queue: QueuedPracticeSession[],
  today = parisDay()
): OfflinePathState {
  const mine = new Set(path.exerciseIds);
  const days = new Set(
    queue
      .filter(({ input }) => input.exercises?.some((exercise) => exercise.exercise_id && mine.has(exercise.exercise_id)))
      .map((entry) => parisDay(entry.input.practiced_at ?? entry.queuedAt))
  );
  const copiedToday = path.todayDone && copiedDay === today;
  const todayDone = copiedToday || days.has(today);
  // Le jour deja compte par le serveur ne compte pas deux fois.
  if (path.todayDone) days.delete(copiedDay);
  const day = path.done + days.size + 1;
  return day > path.total
    ? { day: null, items: null, todayDone }
    : { day, items: path.sessions.find((session) => session.day === day)?.items ?? null, todayDone };
}
