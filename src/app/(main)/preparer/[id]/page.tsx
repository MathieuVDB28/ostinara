import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PrepareView } from "@/components/offline/prepare-view";
import { getPreparation } from "@/lib/actions/prepare";

export async function generateMetadata() {
  const t = await getTranslations("offline.prepare");
  return { title: t("metaTitle") };
}

/** « Preparer ma repete » : tout avoir sur l'appareil avant d'y etre. */
export default async function PreparePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ repete?: string }>;
}) {
  const [{ id }, { repete }] = await Promise.all([params, searchParams]);
  const preparation = await getPreparation(id, repete ?? null);
  if (!preparation) notFound();
  return <PrepareView preparation={preparation} />;
}
