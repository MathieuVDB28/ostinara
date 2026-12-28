"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import { Icon } from "@/components/ui/icon";
import { eventDay, type AgendaEvent } from "@/lib/agenda";
import { isPrepared, preparationHref } from "@/lib/offline/prepared";
import { deviceTimeZone, wallDateKey } from "@/lib/time-zone";

const noSubscribe = () => () => {};

/** La veille et le jour meme d'une repete ou d'un concert qui a une setlist, tant que rien n'est pret ici. */
export function PrepareBanner({ events }: { events: AgendaEvent[] }) {
  // Le jour et ce que garde l'appareil n'existent que dans le navigateur.
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false);
  return ready ? <Banner events={events} /> : null;
}

function Banner({ events }: { events: AgendaEvent[] }) {
  const t = useTranslations("offline.prepare");
  const locale = useIntlLocale();
  const zone = deviceTimeZone();
  const today = wallDateKey(new Date(), zone);
  const tomorrow = new Date(`${today}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const soon = [today, tomorrow.toISOString().slice(0, 10)];
  const event = events.find(
    (one) => one.kind !== "planned" && one.setlistId && !one.done && soon.includes(eventDay(one, zone)) && !isPrepared(one.key)
  );
  if (!event?.setlistId) return null;
  const isToday = eventDay(event, zone) === today;
  const time = event.day ? null : new Date(event.starts_at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: zone });

  return (
    <Link
      href={preparationHref(event.setlistId, event.kind === "rehearsal" ? event.key.slice("rehearsal-".length) : null)}
      className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-accent/50"
    >
      <Icon name="download" className="h-6 w-6 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t(isToday ? "bannerToday" : "bannerTomorrow", { kind: event.kind })}</span>
        <span className="block truncate text-sm text-muted-foreground">{[event.title, event.withName, time].filter(Boolean).join(" · ")}</span>
      </span>
      <Icon name="chevron_right" className="h-5 w-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
