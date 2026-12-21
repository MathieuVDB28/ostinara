import { getTranslations } from "next-intl/server";
import { PeriodRecapPage } from "@/components/year-recap/period-recap-page";

export async function generateMetadata() {
  const t = await getTranslations("periodRecap.banner");
  return { title: t("eyebrowMonth") };
}

/** Le bilan d'un mois (Pro / Band) : `cle` = YYYY-MM. */
export default async function MonthRecapPage({ params }: { params: Promise<{ cle: string }> }) {
  return <PeriodRecapPage kind="month" periodKey={(await params).cle} />;
}
