import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PricingView } from "@/components/subscription/pricing-view";
import { getBandSeats } from "@/lib/actions/band-seats";
import { getMyProfile } from "@/lib/actions/profile";
import { getMyPlanGrant } from "@/lib/plan-grants";
import { toUsageFeature } from "@/lib/usage-features";

export async function generateMetadata() {
  const t = await getTranslations("meta.pricing");
  return { title: t("title"), description: t("description") };
}

/** Les tarifs, connecte. Sans compte, le middleware sert /tarifs a cette adresse. */
export default async function PricingPage({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  const [{ de }, profile, grant, seats] = await Promise.all([
    searchParams,
    getMyProfile(),
    getMyPlanGrant(),
    getBandSeats(),
  ]);
  if (!profile) redirect("/login");

  const subscribed = ["active", "trialing", "past_due"].includes(profile.subscription_status ?? "");
  return (
    <PricingView
      currentPlan={profile.plan}
      offered={grant !== null && grant.plan === profile.plan && !subscribed}
      onSeat={Boolean(seats?.mySeat)}
      source={toUsageFeature(de)}
    />
  );
}
