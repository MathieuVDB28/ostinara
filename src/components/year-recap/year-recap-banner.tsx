import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, Play } from "lucide-react";

/*
 * Couleurs de la charte figees, comme les stories qu'il ouvre : l'encart
 * annonce le bilan avec son propre look, dans les deux themes.
 */
const INK = "#1c1a17";
const PAPER = "#f6f4f1";
const AMBER_LIGHT = "#e0a34a";
const SAND = "#d9cfbf";

/** En tete de l'accueil, tant que le bilan de l'annee n'a pas ete ouvert. */
export function YearRecapBanner({ year }: { year: number }) {
  const t = useTranslations("yearRecap");
  return (
    <Link
      href={`/bilan/${year}`}
      className="flex flex-col gap-2.5 rounded-[20px] p-5 transition-opacity hover:opacity-95"
      style={{ background: INK, color: PAPER }}
    >
      <span className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: AMBER_LIGHT }}>
        {t("banner.eyebrow")}
      </span>
      <span className="flex items-baseline gap-2.5">
        <span className="font-display text-[64px] font-bold leading-[0.9]" style={{ color: AMBER_LIGHT }}>{year}</span>
        <span className="text-lg font-bold leading-tight">{t("banner.title")}</span>
      </span>
      <span className="text-sm" style={{ color: SAND }}>{t("banner.body", { year })}</span>
      <span
        className="inline-flex h-11 items-center gap-2 self-start rounded-full px-[18px] text-[15px] font-bold"
        style={{ background: AMBER_LIGHT, color: "#1e1b17" }}
      >
        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
        {t("banner.cta")}
      </span>
    </Link>
  );
}

/** Dans le Profil, une fois le bilan ouvert : y revenir quand on veut. */
export function YearRecapProfileLink({ year }: { year: number }) {
  const t = useTranslations("yearRecap");
  return (
    <Link
      href={`/bilan/${year}`}
      className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-accent"
    >
      <span className="font-display text-4xl font-bold leading-none text-primary">{year}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t("profileLink.title", { year })}</span>
        <span className="block text-sm text-muted-foreground">{t("profileLink.body")}</span>
      </span>
      <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

/** En tete de l'accueil : le bilan de la semaine ou du mois qui attend d'etre ouvert. */
export function PeriodRecapBanner({ kind, periodKey, minutes, monthName }: {
  kind: "week" | "month";
  periodKey: string;
  minutes: number;
  /** « décembre 2026 », pour le mois. */
  monthName: string;
}) {
  const t = useTranslations("periodRecap.banner");
  const ty = useTranslations("yearRecap");
  const hours = Math.floor(minutes / 60);
  const duration =
    hours > 0
      ? minutes % 60 > 0
        ? ty("duration.hoursMinutes", { hours, minutes: String(minutes % 60).padStart(2, "0") })
        : ty("duration.hours", { hours })
      : ty("duration.minutes", { minutes });
  return (
    <Link
      href={kind === "week" ? `/bilan/semaine/${periodKey}` : `/bilan/mois/${periodKey}`}
      className="flex items-center gap-4 rounded-[20px] p-4 transition-opacity hover:opacity-95"
      style={{ background: INK, color: PAPER }}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: AMBER_LIGHT }}>
          {kind === "week" ? t("eyebrowWeek") : t("eyebrowMonth")}
        </span>
        <span className="text-base font-bold leading-tight">
          {kind === "week" ? t("titleWeek") : t("titleMonth", { month: monthName })}
        </span>
        <span className="text-[13px]" style={{ color: SAND }}>{t("body", { duration })}</span>
      </span>
      <span
        className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold"
        style={{ background: AMBER_LIGHT, color: "#1e1b17" }}
      >
        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        {t("cta")}
      </span>
    </Link>
  );
}
