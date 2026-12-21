"use client";

import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import { Cover } from "@/components/ui/cover";

/** Un lecteur, audio ou video, sans autoplay. */
function Player({ url, type, label }: { url: string; type: "audio" | "video"; label: string }) {
  return type === "video" ? (
    <video src={url} controls preload="metadata" playsInline aria-label={label} className="aspect-video w-full rounded-lg bg-black" />
  ) : (
    <audio src={url} controls preload="metadata" aria-label={label} className="w-full" />
  );
}

export interface BeforeAfterMeta {
  title?: string;
  artist?: string | null;
  cover_url?: string | null;
  before_date?: string;
  after_date?: string;
  before_bpm?: number | null;
  after_bpm?: number | null;
}

/**
 * L'avant / apres d'un morceau dans le feed : les deux prises l'une sous
 * l'autre, avec leur date et le tempo tenu ce jour-la.
 */
export function BeforeAfterFeedCard({
  meta,
  media,
}: {
  meta: BeforeAfterMeta;
  media?: { before: { url: string; type: "audio" | "video" }; after: { url: string; type: "audio" | "video" } };
}) {
  const t = useTranslations("activity.beforeAfterCard");
  const locale = useIntlLocale();
  const date = (value?: string) =>
    value ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(value)) : "";
  const days =
    meta.before_date && meta.after_date
      ? Math.max(0, Math.round((Date.parse(meta.after_date) - Date.parse(meta.before_date)) / 86_400_000))
      : null;

  return (
    <div className="mx-4 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:mx-0">
      <div className="flex items-center gap-3">
        <Cover src={meta.cover_url} className="h-12 w-12 rounded-md" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xl font-extrabold uppercase leading-tight">{meta.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[meta.artist, days !== null ? t("gap", { days }) : null].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      {media ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["before", "after"] as const).map((side) => (
            <div key={side} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-[0.06em]">{t(side)}</span>
                <span className="text-muted-foreground">
                  {date(side === "before" ? meta.before_date : meta.after_date)}
                  {(side === "before" ? meta.before_bpm : meta.after_bpm)
                    ? ` · ${t("bpm", { bpm: (side === "before" ? meta.before_bpm : meta.after_bpm)! })}`
                    : ""}
                </span>
              </div>
              <Player url={media[side].url} type={media[side].type} label={`${t(side)} · ${meta.title ?? ""}`} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("unavailable")}</p>
      )}
    </div>
  );
}
