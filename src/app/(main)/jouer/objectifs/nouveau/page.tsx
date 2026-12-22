import { getTranslations } from "next-intl/server";
import { GoalForm } from "@/components/goals/goal-form";
import { getGoalFormData } from "@/lib/goal-form-data";
import { GOAL_KINDS } from "@/lib/goals";
import { getMyGoals } from "@/lib/goals-server";

export async function generateMetadata() {
  const t = await getTranslations("goals");
  return { title: t("new") };
}

/**
 * Creer un objectif. `?annee=2027` (fin du bilan de l'annee) regle la
 * periode, `?type=` la mesure, `?depuis=` recommence un objectif termine.
 */
export default async function NouvelObjectifPage({
  searchParams,
}: {
  searchParams: Promise<{ annee?: string; type?: string; depuis?: string }>;
}) {
  const [{ annee, type, depuis }, goals, data] = await Promise.all([searchParams, getMyGoals(), getGoalFormData()]);
  return (
    <GoalForm
      {...data}
      from={goals.find((g) => g.id === depuis) ?? null}
      initialKind={GOAL_KINDS.find((kind) => kind === type)}
      initialYear={annee}
    />
  );
}
