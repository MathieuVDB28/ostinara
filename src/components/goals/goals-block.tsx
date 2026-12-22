import Link from "next/link";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import type { GoalView } from "@/lib/goals-server";
import { GoalRow } from "./goals-view";
import { eyebrow, secondaryButton } from "./goal-parts";

/** Assez pour se souvenir ou l'on va ; le reste est sur la page. */
const VISIBLE = 2;

/**
 * Mes objectifs en resume, sur l'accueil (en carte), dans le Carnet et dans
 * Profil : les deux qui finissent le plus tot, ou l'invitation a en fixer un.
 */
export function GoalsBlock({ goals, today, card = false }: { goals: GoalView[]; today: string; card?: boolean }) {
  const t = useTranslations("goals");
  const open = [...goals.filter((g) => g.status === "running"), ...goals.filter((g) => g.status === "upcoming")].slice(0, VISIBLE);

  return (
    <section aria-labelledby="goals-block" className={card ? "rounded-[20px] border border-border bg-card px-[18px] pb-1 pt-[18px]" : ""}>
      <div className={`flex items-center justify-between gap-3 ${card ? "" : "border-b border-border pb-2"}`}>
        <h2 id="goals-block" className={eyebrow}>{t("entry")}</h2>
        {goals.length > 0 && (
          <Link href="/jouer/objectifs" className="-my-2 py-2 text-[13px] font-semibold hover:underline">
            {t("seeAll")}
          </Link>
        )}
      </div>
      {open.length > 0 ? (
        <ul>
          {open.map((goal) => (
            <li key={goal.id} className={`border-b border-border ${card ? "last:border-0" : ""}`}>
              <GoalRow goal={goal} today={today} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-3 pb-3.5 pt-3">
          <p className="text-sm text-secondary-foreground">{t("invite")}</p>
          <Link href="/jouer/objectifs/nouveau" className={secondaryButton}>
            <Plus className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            {t("setOne")}
          </Link>
        </div>
      )}
    </section>
  );
}
