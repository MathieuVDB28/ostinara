import { getTranslations } from "next-intl/server";
import { getMyPaths } from "@/lib/paths/server";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import { PathsList } from "@/components/paths/paths-view";

export async function generateMetadata() {
  const t = await getTranslations("paths");
  return { title: t("title"), description: t("metaDescription") };
}

/** Les parcours guides : ceux en cours, ceux de son instrument, les autres. */
export default async function ParcoursPage() {
  const [progress, primaryInstrument] = await Promise.all([getMyPaths(), getMyPrimaryInstrument()]);
  return <PathsList progress={progress} primaryInstrument={primaryInstrument} />;
}
