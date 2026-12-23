import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { PLANS } from "@/lib/stripe/config";
import type { UserPlan } from "@/types";

/** Ce que contient un plan, par theme : cartes de tarifs, page d'acces anticipe, profil. */
export function PlanFeatures({ plan, className = "" }: { plan: UserPlan; className?: string }) {
  const t = useTranslations("plans");
  return (
    <div className={`space-y-5 ${className}`}>
      {PLANS[plan].groups.map((group) => (
        <div key={group.key}>
          <h4 className="border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {t(`groups.${group.key}`)}
          </h4>
          <ul>
            {group.features.map((feature) => (
              <li key={feature} className="flex items-start gap-2 border-b border-border py-2.5 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" strokeWidth={2.25} aria-hidden="true" />
                <span>{t(`features.${feature}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
