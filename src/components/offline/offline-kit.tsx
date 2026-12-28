"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { INTL_LOCALE, isLocale } from "@/i18n/config";
import type { AgendaEvent } from "@/lib/agenda";
import { deviceTimeZone } from "@/lib/time-zone";
import { Icon } from "@/components/ui/icon";

export const LABEL = "font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground";
export const HEADING = "font-display text-2xl font-extrabold uppercase leading-none";
export const PILL =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-semibold transition-colors hover:bg-accent";

/** La page est pre-rendue : la langue vient du fournisseur client (OfflineIntl). */
export function useOfflineLocale(): string {
  const locale = useLocale();
  return INTL_LOCALE[isLocale(locale) ? locale : "fr"];
}

export function useMinutes(): (minutes: number) => string {
  const tc = useTranslations("common");
  return (minutes) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return tc("duration.minutes", { m });
    return m > 0 ? tc("duration.hoursMinutes", { h, m }) : tc("duration.hours", { h });
  };
}

export function BackLink({ href }: { href: string }) {
  const t = useTranslations("offline.view");
  return (
    <a href={href} className="-ml-1 mb-3 inline-flex min-h-[44px] items-center gap-1 rounded-lg px-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
      <Icon name="chevron_left" className="h-[18px] w-[18px]" />
      {t("back")}
    </a>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-3 text-sm text-muted-foreground">{children}</p>;
}

/** Un rendez-vous ; il ouvre la setlist quand elle est dans la copie. */
export function EventRow({ event, hasSetlist, children }: { event: AgendaEvent; hasSetlist: boolean; children?: ReactNode }) {
  const t = useTranslations("offline.view");
  const locale = useOfflineLocale();
  const timeZone = deviceTimeZone();
  const clock = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone });
  const body = (
    <>
      <p className={LABEL}>
        {t(`kinds.${event.kind}`)} · {event.day ? t("allDay") : `${clock(event.starts_at)} - ${clock(event.ends_at)}`}
      </p>
      <p className="mt-0.5 font-semibold">{event.title}</p>
      {(event.withName || event.location) && (
        <p className="text-sm text-muted-foreground">{[event.withName, event.location].filter(Boolean).join(" · ")}</p>
      )}
    </>
  );
  if (!event.setlistId || !hasSetlist) return <li className="border-b border-border"><div className="py-3">{body}</div>{children}</li>;
  return (
    <li className="border-b border-border">
      <a href={`#setlist/${event.setlistId}`} className="block py-3 hover:bg-accent/50">
        {body}
        <span className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-primary">
          {t("seeSetlist")}
          <Icon name="chevron_right" className="h-4 w-4" />
        </span>
      </a>
      {children}
    </li>
  );
}
