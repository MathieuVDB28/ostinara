import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getMyPaths, getPathExercises } from "@/lib/paths/server";
import { PATHS_BY_ID, pathKeys } from "@/lib/paths/catalog";
import { requirePaidPlan } from "@/lib/actions/plan";
import { PathDetail } from "@/components/paths/paths-view";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const t = await getTranslations("paths");
  return { title: PATHS_BY_ID[id] ? t(`catalog.${id}.name` as Parameters<typeof t>[0]) : t("title") };
}

/** Un parcours guide : la seance du jour, les semaines, recommencer ou quitter. */
export default async function ParcoursDetailPage({ params }: Props) {
  const { id } = await params;
  const path = PATHS_BY_ID[id];
  if (!path) notFound();

  const [progress, exercises, plan] = await Promise.all([getMyPaths(), getPathExercises(), requirePaidPlan()]);
  const exerciseNames = Object.fromEntries(pathKeys(path).map((key) => [key, exercises.get(key)?.name ?? key]));

  return (
    <PathDetail
      pathId={id}
      progress={progress.find((p) => p.pathId === id) ?? null}
      others={progress.filter((p) => p.pathId !== id)}
      exerciseNames={exerciseNames}
      isPaid={plan.allowed}
    />
  );
}
