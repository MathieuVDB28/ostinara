"use client";

import { ChevronLeft, ExternalLink, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { PlanGrant, UserPlan, SubscriptionStatus } from "@/types";
import { BillingInterval } from "@/lib/stripe/config";
import {
  PlanToggle,
  PricingCard,
  SubscriptionStatusBadge,
} from "@/components/subscription";
import { BandSeatsSection } from "@/components/subscription/band-seats-section";
import { getBandSeats } from "@/lib/actions/band-seats";
import { getMyProfile } from "@/lib/actions/profile";
import { getPlanGrant } from "@/lib/actions/plan";
import type { BandSeatsOverview } from "@/lib/band-seats";

interface SubscriptionInfo {
  plan: UserPlan;
  status?: SubscriptionStatus;
  periodEnd?: string;
  stripeCustomerId?: string;
}

export default function SubscriptionPage() {
  const t = useTranslations("plans.account");
  const tc = useTranslations("common");
  const searchParams = useSearchParams();
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<UserPlan | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [interval, setInterval] = useState<BillingInterval>("monthly");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [seats, setSeats] = useState<BandSeatsOverview | null>(null);

  const [grant, setGrant] = useState<PlanGrant | null>(null);

  const isSuccess = searchParams.get("success") === "true";

  const loadSubscription = useCallback(async () => {
    try {
      const [profile, bandSeats, planGrant] = await Promise.all([getMyProfile(), getBandSeats(), getPlanGrant()]);
      setGrant(planGrant);
      setSeats(bandSeats);
      if (profile) {
        setSubscription({
          plan: profile.plan,
          status: profile.subscription_status as SubscriptionStatus | undefined,
          periodEnd: profile.subscription_period_end,
          stripeCustomerId: profile.stripe_customer_id,
        });
      }
    } catch (err) {
      console.error("Error loading subscription:", err);
      setError(t("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  // Au montage, et de nouveau au retour d'un paiement (?success=true).
  useEffect(() => {
    void loadSubscription();
  }, [loadSubscription, isSuccess]);

  // Le message du retour de paiement se deduit de l'adresse ; une action
  // sur la page le remplace.
  const successMessage = success ?? (isSuccess ? t("successCheckout") : null);


  // Offert, et pas encore d'abonnement qui prend la suite.
  const subscribed = ["active", "trialing", "past_due"].includes(subscription?.status ?? "");
  const offered = grant !== null && grant.plan === subscription?.plan && !subscribed;

  const handleSelectPlan = async (plan: UserPlan) => {
    if (!subscription) return;

    // Si c'est le plan actuel, ne rien faire
    if (plan === subscription.plan && !offered) return;

    // Un plan offert se termine tout seul : rien a resilier.
    if (plan === "free" && offered) return;

    // Si on veut passer au plan Free, ouvrir le portal pour annuler
    if (plan === "free") {
      handleOpenPortal();
      return;
    }

    setActionLoading(plan);
    setError(null);

    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, interval }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("changeFailed"));
      }

      if (data.action === "updated") {
        // L'abonnement a été mis à jour directement
        setSuccess(t("updated"));
        await loadSubscription();
        return;
      }

      if (data.url) {
        // Rediriger vers Stripe Checkout
        window.location.href = data.url;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tc("genericError"));
    } finally {
      setActionLoading(null);
    }
  };

  const handleOpenPortal = async () => {
    setPortalLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/stripe/portal", {
        method: "POST",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("portalFailed"));
      }

      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tc("genericError"));
    } finally {
      setPortalLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      {/* En-tete avec retour */}
      <Link
        href="/profil/reglages"
        className="-ml-1 mb-2 inline-flex min-h-[36px] items-center gap-1 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
        {t("back")}
      </Link>
      <div className="mb-8">
        <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("lead")}</p>
      </div>

      {/* Messages */}
      {successMessage && (
        <div className="mb-6 rounded-lg bg-success/10 px-4 py-3 text-sm text-success">
          {successMessage}
        </div>
      )}
      {error && (
        <div className="mb-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Statut actuel */}
      {subscription && (
        <div className="mb-10 border-y border-border py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{t("currentPlan")}</h2>
              <SubscriptionStatusBadge
                plan={subscription.plan}
                status={subscription.status}
                periodEnd={subscription.periodEnd}
                offeredUntil={grant?.ends_at}
              />
            </div>

            {subscription.stripeCustomerId && (
              <button
                onClick={handleOpenPortal}
                disabled={portalLoading}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-border px-4 text-sm font-semibold transition-colors hover:bg-accent disabled:opacity-50"
              >
                {portalLoading ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
                    {t("loading")}
                  </>
                ) : (
                  <>
                    {t("manageBilling")}
                    <ExternalLink className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {seats && (
        <BandSeatsSection
          seats={seats}
          canShare={subscription?.plan === "band" && !seats.mySeat}
          myPlan={subscription?.plan}
          onChange={loadSubscription}
        />
      )}

      {/* Changer de plan : pas tant qu'on occupe la place d'un autre */}
      {!seats?.mySeat && (
      <div className="mb-8">
        <h2 className="mb-4 font-display text-3xl font-extrabold uppercase leading-none">
          {subscription?.plan === "free" ? t("upgrade") : t("change")}
        </h2>

        {/* Toggle */}
        <div className="mb-6">
          <PlanToggle interval={interval} onIntervalChange={setInterval} />
        </div>

        {/* Plans */}
        <div className="grid gap-8 md:grid-cols-3 md:gap-6">
          <PricingCard
            plan="free"
            interval={interval}
            currentPlan={subscription?.plan}
            offered={offered}
            onSelect={handleSelectPlan}
            loading={actionLoading === "free"}
            disabled={actionLoading !== null || offered}
          />
          <PricingCard
            plan="pro"
            interval={interval}
            currentPlan={subscription?.plan}
            offered={offered}
            onSelect={handleSelectPlan}
            loading={actionLoading === "pro"}
            disabled={actionLoading !== null}
          />
          <PricingCard
            plan="band"
            interval={interval}
            currentPlan={subscription?.plan}
            offered={offered}
            onSelect={handleSelectPlan}
            loading={actionLoading === "band"}
            disabled={actionLoading !== null}
          />
        </div>
      </div>

      )}

      {/* Informations sur le prorata */}
      {subscription?.plan !== "free" && !seats?.mySeat && (
        <div className="rounded-lg border border-border bg-card/50 p-4 text-sm text-muted-foreground">
          <p className="flex items-start gap-2">
            <svg
              className="mt-0.5 h-4 w-4 shrink-0 text-chart-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>
              {t("proration")}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
