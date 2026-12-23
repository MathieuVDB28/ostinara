"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { trackUsage } from "@/lib/usage";
import type { UsageFeature } from "@/lib/usage-features";
import type { UserPlan } from "@/types";
import { PlanPicker } from "./plan-picker";

const FAQ = ["shared", "change", "refund", "cancel", "payment"] as const;

interface PricingViewProps {
  currentPlan?: UserPlan;
  offered?: boolean;
  /** Sur la place Band d'un autre : rien a acheter tant qu'on l'occupe. */
  onSeat?: boolean;
  source: UsageFeature;
}

/** La page Tarifs, avec ou sans compte. */
export function PricingView({ currentPlan, offered, onSeat = false, source }: PricingViewProps) {
  const t = useTranslations("plans.pricing");
  const router = useRouter();

  useEffect(() => trackUsage("pricing", source), [source]);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8">
        <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9] sm:text-6xl">
          {t.rich("title", { accent: (chunks) => <span className="text-primary">{chunks}</span> })}
        </h1>
        <p className="mt-3 text-muted-foreground">{t("lead")}</p>
      </div>

      {onSeat && (
        <p className="mb-8 border-y border-border py-4 text-sm">
          {t("onSeat")}{" "}
          <Link href="/account/subscription" className="font-semibold underline underline-offset-2">
            {t("seeSeat")}
          </Link>
        </p>
      )}

      <PlanPicker
        currentPlan={currentPlan}
        offered={offered}
        source={source}
        onUpdated={() => router.push("/account/subscription?success=true")}
      />

      <div className="mt-14 max-w-2xl">
        <h2 className="mb-2 font-display text-3xl font-extrabold uppercase leading-none">{t("faqTitle")}</h2>
        <div className="border-t border-border">
          {FAQ.map((key) => (
            <details key={key} className="group border-b border-border py-3.5">
              <summary className="cursor-pointer list-none font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                {t(`faq.${key}.q`)}
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">{t(`faq.${key}.a`)}</p>
            </details>
          ))}
        </div>
      </div>

      <div className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
        <Lock className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        <span>{t("secure")}</span>
      </div>
    </div>
  );
}
