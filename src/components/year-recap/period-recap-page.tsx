import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { getPeriodRecap } from "@/lib/actions/period-recap";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import { PeriodRecapStories } from "./period-recap-stories";
import type { PeriodKind } from "@/lib/period-recap";

/** La page d'un bilan de semaine ou de mois (routes /bilan/semaine et /bilan/mois). */
export async function PeriodRecapPage({ kind, periodKey }: { kind: PeriodKind; periodKey: string }) {
  const response = await getPeriodRecap(kind, periodKey);
  if (response.status === "notFound") notFound();

  if (response.status === "locked") {
    const t = await getTranslations("periodRecap.locked");
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 py-10">
        <ProUpsell source="month_recap" feature={t("feature")} description={t("description")} />
        <Link href="/accueil" className="text-center text-sm font-semibold text-muted-foreground hover:text-foreground">
          {t("back")}
        </Link>
      </div>
    );
  }

  const user = await getAuthenticatedUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", user!.id)
    .maybeSingle();

  return <PeriodRecapStories result={response.result} name={profile?.display_name || profile?.username || ""} />;
}
