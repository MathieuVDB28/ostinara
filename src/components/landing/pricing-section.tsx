import Link from "next/link";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import { PLANS } from "@/lib/stripe/config";

/** Les trois prix sur l'accueil public ; le detail est sur la page Tarifs. */
export function PricingSection() {
  const t = useTranslations("landing.homePricing");
  const intlLocale = useIntlLocale();
  const euros = (value: number) =>
    new Intl.NumberFormat(intlLocale, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(value);

  return (
    <section id="tarifs" className="border-t border-border">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
        <h2 className="max-w-3xl font-display text-5xl font-extrabold uppercase leading-[0.9] sm:text-6xl">
          {t.rich("title", { accent: (chunks) => <span className="text-primary">{chunks}</span> })}
        </h2>
        <div className="mt-12 grid gap-10 sm:grid-cols-3 sm:gap-8">
          {(["free", "pro", "band"] as const).map((plan) => (
            <article key={plan} className={`border-t-2 pt-5 ${plan === "pro" ? "border-foreground" : "border-border"}`}>
              <h3 className="font-display text-3xl font-extrabold uppercase leading-none">{PLANS[plan].name}</h3>
              <p className="tabular mt-4 flex items-baseline">
                <span className="font-display text-6xl font-extrabold leading-none">
                  {euros(PLANS[plan].monthly?.price ?? 0)}
                </span>
                {plan !== "free" && (
                  <span className="ml-1 text-sm font-semibold text-muted-foreground">{t("perMonth")}</span>
                )}
              </p>
              <p className="mt-4 leading-relaxed text-muted-foreground">{t(`plans.${plan}`)}</p>
            </article>
          ))}
        </div>
        <Link
          href="/pricing"
          className="mt-10 inline-flex min-h-[48px] items-center rounded-xl border border-border px-6 font-semibold transition-colors hover:bg-accent"
        >
          {t("compare")}
        </Link>
      </div>
    </section>
  );
}
