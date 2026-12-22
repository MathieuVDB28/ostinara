import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { GoalDetail } from "@/components/goals/goals-view";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getMyGoals } from "@/lib/goals-server";
import { createClient } from "@/lib/supabase/server";
import { parisDay } from "@/lib/streak";

export async function generateMetadata() {
  const t = await getTranslations("goals");
  return { title: t("title") };
}

export default async function ObjectifPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, goals, plan] = await Promise.all([params, getMyGoals(), requirePaidPlan()]);
  const goal = goals.find((g) => g.id === id);
  if (!goal) notFound();
  let shared = false;
  if (goal.status === "reached") {
    const supabase = await createClient();
    const { count } = await supabase
      .from("activities")
      .select("id", { count: "exact", head: true })
      .eq("user_id", goal.user_id)
      .eq("type", "goal_reached")
      .eq("reference_id", goal.id);
    shared = (count ?? 0) > 0;
  }
  return <GoalDetail goal={goal} shared={shared} isPaid={plan.allowed} today={parisDay()} />;
}
