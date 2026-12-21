"use client";

import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { useIntlLocale } from "@/i18n/intl-locale";
import type { SelfVersus as SelfVersusData, SelfVersusFigures } from "@/lib/actions/self-versus";

/*
 * « Toi contre toi » : le mois en cours face au mois dernier au meme jour,
 * chiffre par chiffre (style Atelier : chiffres condenses, filets). Dans
 * Commu > Defis (a cote du classement) et dans Profil > Progression.
 */

const ROWS: { key: keyof SelfVersusFigures; label: "minutes" | "sessions" | "days" | "bpm" | "mastered" | "streak" }[] = [
  { key: "minutes", label: "minutes" },
  { key: "sessions", label: "sessions" },
  { key: "days", label: "days" },
  { key: "bpmGained", label: "bpm" },
  { key: "mastered", label: "mastered" },
  { key: "longestStreak", label: "streak" },
];

function monthName(key: string, locale: string) {
  const name = new Date(`${key}-01T00:00:00Z`).toLocaleDateString(locale, { month: "long", timeZone: "UTC" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function SelfVersus({ data, showTitle = true }: { data: SelfVersusData; showTitle?: boolean }) {
  const t = useTranslations("selfVersus");
  const locale = useIntlLocale();

  const format = (key: keyof SelfVersusFigures, value: number) => {
    if (key === "minutes") {
      const hours = Math.floor(value / 60);
      return hours > 0
        ? t("hoursValue", { hours, minutes: String(value % 60).padStart(2, "0") })
        : t("minutesValue", { minutes: value });
    }
    if (key === "longestStreak") return t("daysValue", { count: value });
    if (key === "bpmGained") return value > 0 ? `+${value}` : "0";
    return String(value);
  };

  const ahead = ROWS.filter(({ key }) => data.current[key] > data.previous[key]).length;
  const nothingYet = data.current.minutes === 0;

  return (
    <section aria-labelledby="self-versus" className="flex flex-col gap-3">
      {showTitle && (
        <h2 id="self-versus" className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {t("title")}
        </h2>
      )}
      <p className="text-sm text-muted-foreground">
        {t("lead", { month: monthName(data.month, locale), previous: monthName(data.previousMonth, locale).toLowerCase(), day: data.day })}
      </p>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 border-b border-border px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          <span />
          <span className="w-[72px] text-right">{t("thisMonth")}</span>
          <span className="w-[72px] text-right">{t("lastMonth")}</span>
        </div>
        <dl>
          {ROWS.map(({ key, label }, i) => {
            const now = data.current[key];
            const before = data.previous[key];
            const state = now > before ? "better" : now < before ? "worse" : "equal";
            const Icon = state === "better" ? ArrowUp : state === "worse" ? ArrowDown : Minus;
            return (
              <div
                key={key}
                className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-4 py-3 ${i < ROWS.length - 1 ? "border-b border-border" : ""}`}
              >
                <dt className="flex min-w-0 items-center gap-2 text-sm">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${state === "better" ? "text-success" : "text-muted-foreground"}`}
                    aria-label={t(state)}
                  />
                  <span className="truncate">{t(`rows.${label}`)}</span>
                </dt>
                <dd className={`tabular w-[72px] text-right font-display text-2xl font-bold leading-none ${state === "better" ? "text-success" : ""}`}>
                  {format(key, now)}
                </dd>
                <dd className="tabular w-[72px] text-right font-display text-xl font-bold leading-none text-muted-foreground">
                  {format(key, before)}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>

      <p className="font-serif text-[15px] leading-snug">
        {nothingYet ? t("empty") : ahead === ROWS.length ? t("summaryAll") : t("summary", { count: ahead })}
      </p>
    </section>
  );
}
