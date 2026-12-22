import { useTranslations } from "next-intl";
import { Trophy } from "lucide-react";
import { Cover } from "@/components/ui/cover";
import { useIntlLocale } from "@/i18n/intl-locale";
import { goalDate, goalName } from "@/lib/goal-format";
import { parisDay } from "@/lib/streak";
import type { GoalActivityMetadata } from "@/types";
import { GOAL_ICONS } from "./goal-parts";

/** Un objectif atteint, tel que les amis le voient dans le feed. */
export function GoalFeedCard({ meta }: { meta: GoalActivityMetadata }) {
  const t = useTranslations("goals");
  const locale = useIntlLocale();
  const Icon = GOAL_ICONS[meta.kind];
  if (!Icon) return null;

  return (
    <div className="px-4 sm:px-0">
      <div className="flex items-center gap-4 rounded-[20px] border border-border bg-card p-4">
        {meta.item_cover_url ? (
          <Cover src={meta.item_cover_url} className="h-16 w-16 rounded-[10px]" />
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[10px] bg-accent text-primary">
            <Icon className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
          </span>
        )}
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="break-words font-display text-2xl font-bold uppercase leading-none">{goalName(meta, parisDay(), locale, t)}</p>
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-success">
            <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t("reachedOn", { date: goalDate(meta.reached_on, locale, true) })}
          </p>
        </div>
      </div>
    </div>
  );
}
