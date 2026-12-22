import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { useIntlLocale } from "@/i18n/intl-locale";
import { goalName } from "@/lib/goal-format";
import type { GoalView } from "@/lib/goals-server";
import { parisDay } from "@/lib/streak";
import { Big, Eyebrow } from "@/components/year-recap/stories-kit";

const VISIBLE = 5;

/** L'ecran « Tes objectifs » des bilans du mois et de l'annee. */
export function GoalsStory({ goals }: { goals: GoalView[] }) {
  const t = useTranslations("goals");
  const locale = useIntlLocale();
  const reached = goals.filter((g) => g.status === "reached").length;
  return (
    <>
      <Eyebrow>{t("story.eyebrow")}</Eyebrow>
      <div className="flex items-baseline gap-2.5">
        <Big size={150}>{reached}</Big>
        <Big size={48}>{t("story.outOf", { count: goals.length })}</Big>
      </div>
      <p className="font-serif text-xl leading-snug">{t("story.body", { reached, count: goals.length })}</p>
      <ul className="mt-2 flex flex-col gap-2.5">
        {goals.slice(0, VISIBLE).map((goal) => (
          <li key={goal.id} className="flex items-center justify-between gap-3 text-base font-semibold">
            <span className="min-w-0 break-words">{goalName(goal, parisDay(), locale, t)}</span>
            {goal.status === "reached" ? (
              <>
                <Check className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span className="sr-only">{t("story.reached")}</span>
              </>
            ) : (
              goal.kind !== "free" && <Big size={26}>{t("percent", { percent: goal.percent })}</Big>
            )}
          </li>
        ))}
      </ul>
      {goals.length > VISIBLE && <span className="text-sm">{t("story.more", { count: goals.length - VISIBLE })}</span>}
    </>
  );
}
