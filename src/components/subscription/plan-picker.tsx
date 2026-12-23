"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { BillingInterval } from "@/lib/stripe/config";
import type { UsageFeature } from "@/lib/usage-features";
import type { UserPlan } from "@/types";
import { PlanToggle } from "./plan-toggle";
import { PricingCard } from "./pricing-card";

const PLAN_ORDER: UserPlan[] = ["free", "pro", "band"];

interface PlanPickerProps {
  /** Absent : visiteur sans compte, les boutons menent a l'inscription. */
  currentPlan?: UserPlan;
  /** Le plan en cours est offert, sans abonnement derriere. */
  offered?: boolean;
  /** Ce qui a mene ici, pour le compteur d'usage. */
  source: UsageFeature;
  /** Apres un changement d'abonnement sans page de paiement. */
  onUpdated: () => void;
}

/** Le choix du plan et le paiement : page Tarifs et page Abonnement. */
export function PlanPicker({ currentPlan, offered = false, source, onUpdated }: PlanPickerProps) {
  const t = useTranslations("plans.account");
  const tc = useTranslations("common");
  const router = useRouter();
  const [interval, setInterval] = useState<BillingInterval>("monthly");
  const [loading, setLoading] = useState<UserPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (plan: UserPlan) => {
    if (!currentPlan) {
      router.push("/register");
      return;
    }
    if (plan === currentPlan && !offered) return;

    setLoading(plan);
    setError(null);
    try {
      // Revenir au Free, c'est resilier : dans l'espace client de Stripe.
      const response =
        plan === "free"
          ? await fetch("/api/stripe/portal", { method: "POST" })
          : await fetch("/api/stripe/checkout", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ plan, interval, source }),
            });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t(plan === "free" ? "portalFailed" : "changeFailed"));
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : tc("genericError"));
    }
    setLoading(null);
  };

  return (
    <div>
      <div className="mb-8">
        <PlanToggle interval={interval} onIntervalChange={setInterval} />
      </div>
      {error && (
        <p role="alert" className="mb-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="grid gap-8 md:grid-cols-3 md:gap-6">
        {PLAN_ORDER.map((plan) => (
          <PricingCard
            key={plan}
            plan={plan}
            interval={interval}
            currentPlan={currentPlan}
            offered={offered}
            onSelect={choose}
            loading={loading === plan}
            // Un plan offert se termine tout seul : rien a resilier.
            disabled={loading !== null || (plan === "free" && offered)}
          />
        ))}
      </div>
    </div>
  );
}
