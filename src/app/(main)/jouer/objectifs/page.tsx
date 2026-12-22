import { getTranslations } from "next-intl/server";
import { GoalsList } from "@/components/goals/goals-view";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getMyGoals } from "@/lib/goals-server";
import { parisDay } from "@/lib/streak";

export async function generateMetadata() {
  const t = await getTranslations("goals");
  return { title: t("title"), description: t("metaDescription") };
}

/** Mes objectifs : en cours, a venir, termines. */
export default async function ObjectifsPage() {
  const [goals, plan] = await Promise.all([getMyGoals(), requirePaidPlan()]);
  return <GoalsList goals={goals} isPaid={plan.allowed} today={parisDay()} />;
}
