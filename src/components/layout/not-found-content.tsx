import Link from "next/link";
import { getTranslations } from "next-intl/server";

/** La page introuvable, dans les couleurs de l'app. */
export async function NotFoundContent() {
  const t = await getTranslations("common.notFound");
  return (
    <div className="flex min-h-[60vh] flex-col items-start justify-center gap-4 px-5">
      <p className="font-display text-8xl font-extrabold leading-none text-primary">404</p>
      <h1 className="font-display text-4xl font-extrabold uppercase leading-none">{t("title")}</h1>
      <p className="max-w-sm text-muted-foreground">{t("body")}</p>
      <Link
        href="/"
        className="mt-2 inline-flex min-h-[46px] items-center rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
      >
        {t("home")}
      </Link>
    </div>
  );
}
