import { getExercises } from "@/lib/actions/exercises";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getAllSongPracticeStats } from "@/lib/actions/practice";
import { getSongs } from "@/lib/actions/songs";
import { FREE_GOAL_LIMIT } from "@/lib/goals";
import { getMyGoals } from "@/lib/goals-server";
import { songTargetBpm } from "@/lib/song-progress";
import { parisDay } from "@/lib/streak";
import type { GoalFormItem } from "@/components/goals/goal-form";

/** Ce que le formulaire d'objectif propose. Cote serveur seulement. */
export async function getGoalFormData(): Promise<{
  songs: GoalFormItem[];
  exercises: GoalFormItem[];
  isPaid: boolean;
  full: boolean;
  today: string;
}> {
  const [songs, stats, exercises, plan, goals] = await Promise.all([
    getSongs(),
    getAllSongPracticeStats(),
    getExercises(),
    requirePaidPlan(),
    getMyGoals(),
  ]);
  const open = goals.filter((g) => g.status === "running" || g.status === "upcoming").length;
  // Ceux que l'on travaille d'abord, puis ceux qui attendent, puis les maitrises.
  const rank = { learning: 0, want_to_learn: 1, mastered: 2 } as const;
  return {
    songs: [...songs]
      .sort((a, b) => rank[a.status] - rank[b.status])
      .map((song) => ({
        id: song.id,
        title: song.title,
        subtitle: song.artist ?? null,
        coverUrl: song.cover_url ?? null,
        best: stats[song.id]?.bestBpm ?? null,
        target: songTargetBpm(song)?.bpm ?? null,
        mastered: song.status === "mastered",
      })),
    exercises: exercises.map((exercise) => ({
      id: exercise.id,
      title: exercise.name,
      subtitle: null,
      coverUrl: null,
      best: exercise.user_progress?.best_bpm ?? null,
      target: exercise.target_bpm ?? null,
      mastered: false,
    })),
    isPaid: plan.allowed,
    full: !plan.allowed && open >= FREE_GOAL_LIMIT,
    today: parisDay(),
  };
}
