import Link from "next/link";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import { PLANS } from "@/lib/stripe/config";
import type { PlanGrant } from "@/types";

export interface PlanGrantBannerProps extends PlanGrant {
  daysLeft: number;
  /** La derniere semaine : on parle de la suite. */
  ending: boolean;
}

/** En tete de l'accueil : l'offre de lancement qui commence, puis qui se termine. */
export function PlanGrantBanner({ plan, ends_at, daysLeft, ending }: PlanGrantBannerProps) {
  const t = useTranslations("plans.grant");
  const intlLocale = useIntlLocale();
  const date = new Date(ends_at).toLocaleDateString(intlLocale, {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  });
  return (
    <section className="border-y border-border py-5">
      <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        {t("eyebrow")}
      </p>
      <h2 className="mt-2 font-display text-2xl font-extrabold uppercase leading-none">
        {t("title", { plan: PLANS[plan].name, date })}
      </h2>
      <p className="mt-1.5 text-sm text-muted-foreground">{ending ? t("ending", { days: daysLeft }) : t("body")}</p>
      <Link
        href="/account/subscription"
        className="mt-4 inline-flex min-h-[40px] items-center rounded-xl border border-border px-4 text-sm font-semibold transition-colors hover:bg-accent"
      >
        {t("cta")}
      </Link>
    </section>
  );
}
