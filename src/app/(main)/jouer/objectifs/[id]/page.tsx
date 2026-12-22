import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GoalDetail } from "@/components/goals/goals-view";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getMyGoals } from "@/lib/goals-server";
import { parisDay } from "@/lib/streak";

export async function generateMetadata() {
  const t = await getTranslations("goals");
  return { title: t("title") };
}

export default async function ObjectifPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, goals, plan] = await Promise.all([params, getMyGoals(), requirePaidPlan()]);
  const goal = goals.find((g) => g.id === id);
  if (!goal) notFound();
  return <GoalDetail goal={goal} isPaid={plan.allowed} today={parisDay()} />;
}
