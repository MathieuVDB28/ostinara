import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getYearRecap } from "@/lib/actions/year-recap";
import { YearRecapStories } from "@/components/year-recap/year-recap-stories";

interface Props {
  params: Promise<{ annee: string }>;
}

function parseYear(value: string): number | null {
  return /^\d{4}$/.test(value) ? Number(value) : null;
}

export async function generateMetadata({ params }: Props) {
  const year = parseYear((await params).annee);
  const t = await getTranslations("yearRecap");
  return { title: year ? t("metaTitle", { year }) : undefined };
}

/**
 * Le bilan de l'annee, en stories plein ecran. Ouvert a tous a partir du
 * 28 decembre, a l'equipe avant (getYearRecapAccess) ; sinon, introuvable.
 */
export default async function YearRecapPage({ params }: Props) {
  const year = parseYear((await params).annee);
  if (!year) notFound();

  const result = await getYearRecap(year);
  if (!result) notFound();

  return <YearRecapStories result={result} />;
}
