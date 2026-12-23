import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { StageView } from "@/components/stage/stage-view";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import { getStage } from "@/lib/stage-server";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("stage");
  return { title: t("title"), robots: { index: false } };
}

/** Le mode scene d'une setlist, hors de la navigation de l'app : tout l'ecran. */
export default async function StagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getAuthenticatedUser())) redirect("/login");
  const result = await getStage(id);
  if (!result) notFound();
  if (result.state === "ok") return <StageView stage={result.stage} />;

  const t = await getTranslations("stage");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      {result.state === "locked" ? (
        <ProUpsell source="stage" feature={t("title")} description={t("locked")} />
      ) : (
        <div>
          <h1 className="font-display text-4xl font-extrabold uppercase leading-none">{t("title")}</h1>
          <p className="mt-3 text-muted-foreground">{t("bandInactive")}</p>
        </div>
      )}
      <Link href={`/setlists/${id}`} className="font-semibold underline underline-offset-2">
        {t("backTo", { name: result.name })}
      </Link>
    </main>
  );
}
