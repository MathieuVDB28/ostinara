import { getTranslations } from "next-intl/server";
import { PeriodRecapPage } from "@/components/year-recap/period-recap-page";

export async function generateMetadata() {
  const t = await getTranslations("periodRecap.banner");
  return { title: t("eyebrowWeek") };
}

/** Le bilan d'une semaine : `cle` = son lundi (YYYY-MM-DD). */
export default async function WeekRecapPage({ params }: { params: Promise<{ cle: string }> }) {
  return <PeriodRecapPage kind="week" periodKey={(await params).cle} />;
}
