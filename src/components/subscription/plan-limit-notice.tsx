"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { trackUsage } from "@/lib/usage";
import { pricingHref, type UsageFeature } from "@/lib/usage-features";

const EVENT = "ostinara:plan-limit";

interface Notice {
  text: string;
  source: UsageFeature;
}

/**
 * Une limite du plan Free vient d'arreter un geste : on le dit, avec le lien
 * vers les tarifs. Sans effet si l'action a reussi ou echoue pour autre chose.
 */
export function announcePlanLimit(result: { limit?: UsageFeature; error?: string }) {
  if (!result.limit || !result.error) return;
  window.dispatchEvent(new CustomEvent<Notice>(EVENT, { detail: { text: result.error, source: result.limit } }));
}

/** Monte une fois dans le layout : les gestes sans formulaire n'ont pas ou ecrire une erreur. */
export function PlanLimitNotice() {
  const t = useTranslations("plans.limitNotice");
  const [message, setMessage] = useState<Notice | null>(null);

  useEffect(() => {
    const onLimit = (event: Event) => setMessage((event as CustomEvent<Notice>).detail);
    window.addEventListener(EVENT, onLimit);
    return () => window.removeEventListener(EVENT, onLimit);
  }, []);

  if (!message) return null;

  return (
    <div
      role="alert"
      className="fixed inset-x-4 bottom-24 z-[80] mx-auto flex max-w-md items-start gap-3 rounded-2xl bg-foreground p-4 text-background shadow-md lg:bottom-6"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm">{message.text}</p>
        <Link
          href={pricingHref(message.source)}
          onClick={() => {
            trackUsage("upsell_click", message.source);
            setMessage(null);
          }}
          className="mt-3 inline-flex min-h-[40px] items-center rounded-xl bg-background px-4 text-sm font-bold text-foreground transition-opacity hover:opacity-90"
        >
          {t("cta")}
        </Link>
      </div>
      <button
        type="button"
        onClick={() => setMessage(null)}
        aria-label={t("close")}
        className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
      >
        <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}
