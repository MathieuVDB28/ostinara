import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GoalForm } from "@/components/goals/goal-form";
import { getGoalFormData } from "@/lib/goal-form-data";
import { getMyGoals } from "@/lib/goals-server";

export async function generateMetadata() {
  const t = await getTranslations("goals");
  return { title: t("edit") };
}

export default async function ModifierObjectifPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, goals, data] = await Promise.all([params, getMyGoals(), getGoalFormData()]);
  const goal = goals.find((g) => g.id === id);
  if (!goal) notFound();
  // Un objectif termine ne se corrige plus : on le prolonge ou on le recommence.
  if (goal.status === "reached" || goal.status === "ended") redirect(`/jouer/objectifs/${id}`);
  return <GoalForm {...data} from={goal} editing />;
}
