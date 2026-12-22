import { useTranslations } from "next-intl";
import { Trophy } from "lucide-react";
import { useIntlLocale } from "@/i18n/intl-locale";
import { goalAmount, goalName } from "@/lib/goal-format";
import type { SessionGoalGain } from "@/lib/goals-server";
import { parisDay } from "@/lib/streak";
import { Reading } from "./goals-view";

/** Dans le bilan de session : les objectifs qu'elle a fait avancer, avant (plein) et apres (clair). */
export function SessionGoals({ gains }: { gains: SessionGoalGain[] }) {
  const t = useTranslations("goals");
  const locale = useIntlLocale();
  const today = parisDay();

  return (
    <section aria-label={t("debriefTitle")} className="flex flex-col rounded-2xl border border-border bg-card px-4">
      {gains.map(({ goal, before, reachedNow }) => {
        const gained = goal.current - before.current;
        return (
          <div key={goal.id} className="flex flex-col gap-2 border-b border-border py-3.5 last:border-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-sm font-semibold">{goalName(goal, today, locale, t)}</span>
              {!reachedNow && <Reading goal={goal} />}
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div className="absolute inset-y-0 left-0 rounded-full bg-primary/45" style={{ width: `${goal.percent}%` }} />
              <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${Math.min(before.percent, goal.percent)}%` }} />
            </div>
            {reachedNow ? (
              <span className="flex items-center gap-1.5 text-[13px] font-bold text-success">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                {t("reachedNow")}
              </span>
            ) : (
              // Un premier tempo n'est pas un gain.
              before.current > 0 || !["tempo", "exercise_tempo"].includes(goal.kind) ? (
                <span className="text-xs text-muted-foreground">{t("gained", { amount: goalAmount(goal.kind, gained, t) })}</span>
              ) : null
            )}
          </div>
        );
      })}
    </section>
  );
}
