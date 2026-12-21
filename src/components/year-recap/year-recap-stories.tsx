"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Disc3, Share2, Trophy, X } from "lucide-react";
import { Cover } from "@/components/ui/cover";
import { useIntlLocale } from "@/i18n/intl-locale";
import { badgeLabel } from "@/lib/badges/catalog";
import { instrumentLabel } from "@/lib/instruments";
import { markYearRecapSeen, setYearRecapShared, type YearRecapResult } from "@/lib/actions/year-recap";
import { recapHighlights, recapScreens, type RecapScreen, type YearRecap } from "@/lib/year-recap";
import { formatHighlight, formatRecapDuration } from "@/lib/year-recap-format";

/*
 * Les couleurs des stories sont celles de la charte (globals.css), figees :
 * un bilan se regarde et se partage pareil en theme clair et sombre. Fond
 * d'encre, ambre, papier et vert alternent d'un ecran a l'autre.
 */
const INK = "#1c1a17";
const PAPER = "#f6f4f1";
const AMBER = "#8a5214";
const AMBER_LIGHT = "#e0a34a";
const GREEN = "#2f6b3c";
const SAND = "#d9cfbf";

const THEMES: Record<RecapScreen, { bg: string; fg: string }> = {
  intro: { bg: INK, fg: PAPER },
  time: { bg: AMBER, fg: "#ffffff" },
  streak: { bg: PAPER, fg: INK },
  instruments: { bg: INK, fg: PAPER },
  progress: { bg: GREEN, fg: "#ffffff" },
  mastered: { bg: PAPER, fg: INK },
  song: { bg: AMBER, fg: "#ffffff" },
  badges: { bg: INK, fg: PAPER },
  listening: { bg: PAPER, fg: INK },
  band: { bg: GREEN, fg: "#ffffff" },
  end: { bg: INK, fg: PAPER },
  shortTime: { bg: AMBER, fg: "#ffffff" },
  shortEnd: { bg: INK, fg: PAPER },
};

const TIER_RINGS = ["#b0703a", "#c9c1b4", AMBER_LIGHT];

type T = ReturnType<typeof useTranslations<"yearRecap">>;

/** « 2 mars » : un jour YYYY-MM-DD, sans decalage de fuseau. */
function formatDay(day: string, locale: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" });
}

function monthName(year: number, month: number, locale: string) {
  const name = new Date(Date.UTC(year, month, 1)).toLocaleDateString(locale, { month: "long", timeZone: "UTC" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const formatDuration = (minutes: number, t: T) => formatRecapDuration(minutes, t);

interface Props {
  result: YearRecapResult;
}

export function YearRecapStories({ result }: Props) {
  const { recap, displayName } = result;
  const t = useTranslations("yearRecap");
  const router = useRouter();
  const screens = useMemo(() => recapScreens(recap), [recap]);
  const [index, setIndex] = useState(0);
  const screen = screens[Math.min(index, screens.length - 1)];
  const theme = THEMES[screen];
  const light = theme.bg === PAPER;

  // Ouvert : l'encart de l'accueil s'efface.
  useEffect(() => {
    markYearRecapSeen(recap.year).catch(console.error);
  }, [recap.year]);

  const next = useCallback(() => setIndex((i) => Math.min(i + 1, screens.length - 1)), [screens.length]);
  const previous = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") previous();
      else if (event.key === "Escape") router.push("/accueil");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, previous, router]);

  const interactive = screen === "end" || screen === "shortEnd";

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-center"
      style={{ background: theme.bg, color: theme.fg }}
      role="region"
      aria-label={t("metaTitle", { year: recap.year })}
    >
      <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden">
        {/* Avancement et fermeture */}
        <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+10px)] z-30 flex flex-col gap-2">
          <div className="flex gap-1">
            {screens.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={t("nav.screen", { number: i + 1 })}
                aria-current={i === index ? "step" : undefined}
                className="flex h-5 flex-1 items-center"
              >
                <span
                  className="block h-[3px] w-full rounded-full"
                  style={{
                    background:
                      i <= index
                        ? light ? INK : "#ffffff"
                        : light ? "rgba(28,26,23,0.2)" : "rgba(255,255,255,0.35)",
                  }}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-bold">{t("nav.brand", { year: recap.year })}</span>
            <Link
              href="/accueil"
              aria-label={t("nav.close")}
              className="flex h-11 w-11 items-center justify-center rounded-full"
            >
              <X className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Zones de navigation : un tiers a gauche pour revenir, le reste pour avancer. */}
        {!interactive && (
          <>
            <button
              type="button"
              onClick={previous}
              aria-label={t("nav.previous")}
              className="absolute bottom-0 left-0 top-24 z-10 w-[35%] cursor-w-resize"
            />
            <button
              type="button"
              onClick={next}
              aria-label={t("nav.next")}
              className="absolute bottom-0 right-0 top-24 z-10 w-[65%] cursor-e-resize"
            />
          </>
        )}

        <div
          key={screen}
          className="relative flex flex-1 flex-col justify-center gap-[18px] overflow-y-auto px-7 pb-12 pt-28 recap-rise"
        >
          <Screen screen={screen} recap={recap} name={displayName} onRestart={() => setIndex(0)} result={result} />
        </div>
      </div>
    </div>
  );
}

function Eyebrow({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <span className="text-xs font-bold uppercase tracking-[0.1em]" style={color ? { color } : undefined}>
      {children}
    </span>
  );
}

function Big({ children, size, color }: { children: React.ReactNode; size: number; color?: string }) {
  return (
    <span className="font-display font-bold leading-[0.9]" style={{ fontSize: size, color }}>
      {children}
    </span>
  );
}

function Stat({ value, label, size = 52 }: { value: React.ReactNode; label: string; size?: number }) {
  return (
    <div className="min-w-0">
      <div className="font-display font-bold leading-[0.9]" style={{ fontSize: size }}>{value}</div>
      <div className="mt-1 text-sm">{label}</div>
    </div>
  );
}

function Screen({
  screen,
  recap,
  name,
  onRestart,
  result,
}: {
  screen: RecapScreen;
  recap: YearRecap;
  name: string;
  onRestart: () => void;
  result: YearRecapResult;
}) {
  const t = useTranslations("yearRecap");
  const te = useTranslations("enums");
  const tb = useTranslations("badges");
  const locale = useIntlLocale();
  const { practice, progress } = recap;
  const hoursBig = practice.minutes >= 60;

  switch (screen) {
    case "intro":
      return (
        <>
          <Eyebrow color={AMBER_LIGHT}>{t("intro.eyebrow")}</Eyebrow>
          <Big size={150} color={AMBER_LIGHT}>{recap.year}</Big>
          <p className="font-serif text-2xl leading-snug">{t("intro.body", { name: name || "none" })}</p>
          <span className="mt-6 text-sm" style={{ color: SAND }}>{t("intro.hint")}</span>
        </>
      );

    case "time": {
      const days = Math.floor(practice.minutes / 1440);
      const hours = Math.floor((practice.minutes % 1440) / 60);
      return (
        <>
          <Eyebrow>{t("time.eyebrow")}</Eyebrow>
          <div className="flex items-baseline gap-2">
            <Big size={180}>{hoursBig ? Math.floor(practice.minutes / 60) : practice.minutes}</Big>
            <Big size={64}>{hoursBig ? t("duration.hoursUnit") : t("duration.minutesUnit")}</Big>
          </div>
          <p className="font-serif text-[22px] leading-snug">
            {days > 0 ? t("time.equivalence", { days, hours }) : t("time.equivalenceShort")}
          </p>
          <div className="mt-3 flex gap-7">
            <Stat value={practice.sessions} label={t("time.sessions", { count: practice.sessions })} />
            <Stat value={practice.days} label={t("time.days", { count: practice.days })} />
          </div>
        </>
      );
    }

    case "streak": {
      const streak = practice.longestStreak!;
      const max = Math.max(...practice.months, 1);
      return (
        <>
          <Eyebrow color={AMBER}>{t("streak.eyebrow")}</Eyebrow>
          <div className="flex flex-wrap items-baseline gap-x-2.5">
            <Big size={180}>{streak.days}</Big>
            <Big size={52}>{t("streak.unit", { count: streak.days })}</Big>
          </div>
          <p className="font-serif text-xl leading-snug">
            {streak.days > 1
              ? t("streak.range", { from: formatDay(streak.from, locale), to: formatDay(streak.to, locale) })
              : t("streak.single", { date: formatDay(streak.from, locale) })}
          </p>
          <div className="mt-4 grid h-[150px] grid-cols-12 items-end gap-[5px]" aria-hidden="true">
            {practice.months.map((m, i) => (
              <div key={i} className="flex h-full flex-col items-center justify-end gap-1.5">
                <div
                  className="w-full rounded"
                  style={{ height: `${Math.round((m / max) * 120)}px`, background: i === practice.bestMonth ? AMBER : "#c99a5c" }}
                />
                <span className="text-[11px]" style={{ color: "#5e5850", fontWeight: i === practice.bestMonth ? 700 : 500 }}>
                  {monthName(recap.year, i, locale).charAt(0)}
                </span>
              </div>
            ))}
          </div>
          {practice.bestMonth !== null && (
            <span className="text-[15px]">
              {t.rich("streak.bestMonth", {
                month: monthName(recap.year, practice.bestMonth, locale),
                duration: formatDuration(practice.months[practice.bestMonth], t),
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </span>
          )}
        </>
      );
    }

    case "instruments": {
      const total = practice.instruments.reduce((s, i) => s + i.minutes, 0) || 1;
      return (
        <>
          <Eyebrow color={AMBER_LIGHT}>{t("instruments.eyebrow")}</Eyebrow>
          {practice.instruments.slice(0, 4).map((entry) => (
            <div key={entry.instrument} className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <Big size={52}>{instrumentLabel({ instrument: entry.instrument, custom_label: null }, te)}</Big>
                <Big size={40} color={AMBER_LIGHT}>{formatDuration(entry.minutes, t)}</Big>
              </div>
              <div className="h-3.5 rounded-full" style={{ background: "#332e27" }}>
                <div className="h-full rounded-full" style={{ width: `${Math.round((entry.minutes / total) * 100)}%`, background: AMBER_LIGHT }} />
              </div>
            </div>
          ))}
          <p className="font-serif text-xl leading-snug">
            {t("instruments.note", { instrument: instrumentLabel({ instrument: practice.instruments[0].instrument, custom_label: null }, te) })}
          </p>
        </>
      );
    }

    case "progress":
      return (
        <>
          <Eyebrow>{t("progress.eyebrow")}</Eyebrow>
          <Big size={140}>+{progress.bpmGained}</Big>
          <Big size={40}>{t("progress.unit")}</Big>
          {progress.best && (
            <div className="mt-5 flex flex-col gap-2.5 rounded-[18px] p-[18px]" style={{ background: "rgba(255,255,255,0.12)" }}>
              <span className="text-[13px] font-bold">{t("progress.best")}</span>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-bold">{progress.best.title}</div>
                  <div className="truncate text-[13px]">
                    {[progress.best.artist, instrumentLabel({ instrument: progress.best.instrument, custom_label: null }, te).toLowerCase()].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="flex shrink-0 items-baseline gap-2">
                  <Big size={30}>{progress.best.from}</Big>
                  <ArrowRight className="h-4 w-5 self-center" aria-hidden="true" />
                  <Big size={44}>{progress.best.to}</Big>
                </div>
              </div>
            </div>
          )}
        </>
      );

    case "mastered": {
      const extra = recap.mastered.count - recap.mastered.songs.length;
      return (
        <>
          <Eyebrow color={GREEN}>{t("mastered.eyebrow")}</Eyebrow>
          <div className="flex flex-wrap items-baseline gap-x-2.5">
            <Big size={150}>{recap.mastered.count}</Big>
            <Big size={48}>{t("mastered.unit", { count: recap.mastered.count })}</Big>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {recap.mastered.songs.map((song, i) => (
              <div key={i} className="flex min-w-0 flex-col gap-1">
                <Cover src={song.cover_url} className="aspect-square w-full rounded-[10px]" />
                <span className="truncate text-[13px] font-bold leading-tight">{song.title}</span>
              </div>
            ))}
          </div>
          {extra > 0 && <span className="text-sm">{t("mastered.more", { count: extra })}</span>}
        </>
      );
    }

    case "song": {
      const song = recap.songOfYear!;
      return (
        <>
          <Eyebrow>{t("song.eyebrow")}</Eyebrow>
          <Cover src={song.cover_url} className="h-[200px] w-[200px] rounded-[14px]" priority />
          <Big size={64}>{song.title}</Big>
          <span className="-mt-2 text-base">{[song.artist, song.album].filter(Boolean).join(" · ")}</span>
          <div className="flex gap-7">
            <Stat value={formatDuration(song.minutes, t)} label={t("song.time")} size={44} />
            <Stat value={song.sessions} label={t("song.sessions", { count: song.sessions })} size={44} />
          </div>
          {song.record && (
            <p className="font-serif text-lg leading-snug">
              {t("song.record", { bpm: song.record.bpm, date: formatDay(song.record.date, locale) })}
              {song.toTarget ? ` ${t("song.toTarget", { count: song.toTarget })}` : ""}
            </p>
          )}
        </>
      );
    }

    case "badges":
      return (
        <>
          <Eyebrow color={AMBER_LIGHT}>{t("badges.eyebrow", { count: recap.badges.count })}</Eyebrow>
          <Big size={150}>{recap.badges.count}</Big>
          <ul className="flex flex-col gap-2.5">
            {recap.badges.list.map((badge) => (
              <li key={badge.badge_id} className="flex items-center gap-3">
                <span
                  className="h-[30px] w-[30px] shrink-0 rounded-full border-[3px]"
                  style={{ borderColor: TIER_RINGS[Math.min(badge.level, 3) - 1] }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-base font-semibold">
                  {badgeLabel(badge.badge_id, badge.level, practice.instruments[0]?.instrument, tb)}
                </span>
                {badge.times > 1 && <span className="text-sm" style={{ color: SAND }}>{t("badges.times", { count: badge.times })}</span>}
              </li>
            ))}
          </ul>
        </>
      );

    case "listening": {
      const { listening } = recap;
      return (
        <>
          <Eyebrow color={AMBER}>{t("listening.eyebrow")}</Eyebrow>
          <div className="flex flex-wrap items-baseline gap-x-2.5">
            <Big size={150}>{listening.count}</Big>
            <Big size={48}>{t("listening.unit", { count: listening.count })}</Big>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {listening.average !== null && (
              <div className="rounded-2xl border bg-white p-3.5" style={{ borderColor: "#e4dfd6" }}>
                <Big size={44}>{listening.average.toLocaleString(locale)}</Big>
                <div className="mt-1 text-[13px]" style={{ color: "#5e5850" }}>{t("listening.average")}</div>
              </div>
            )}
            {listening.topArtist && (
              <div className="rounded-2xl border bg-white p-3.5" style={{ borderColor: "#e4dfd6" }}>
                <Big size={44}>{listening.topArtist.count}</Big>
                <div className="mt-1 text-[13px]" style={{ color: "#5e5850" }}>
                  {t("listening.topArtist", { count: listening.topArtist.count, name: listening.topArtist.name })}
                </div>
              </div>
            )}
          </div>
          {listening.favorite && (
            <div className="flex items-center gap-3.5 rounded-2xl p-4" style={{ background: INK, color: PAPER }}>
              <Cover src={listening.favorite.cover_url} className="h-16 w-16 rounded-md" />
              <div className="min-w-0">
                <div className="text-xs" style={{ color: SAND }}>{t("listening.favorite")}</div>
                <div className="truncate font-serif text-xl">{listening.favorite.album}</div>
                <div className="truncate text-[13px]" style={{ color: SAND }}>{listening.favorite.artist}</div>
              </div>
              <Big size={48} color={AMBER_LIGHT}>{listening.favorite.rating}</Big>
            </div>
          )}
        </>
      );
    }

    case "band": {
      const { band, community } = recap;
      const hasBand = band.rehearsals + band.concerts + band.jams > 0;
      const hasFriends = community.covers + community.challengesWon + community.friendsAdded > 0;
      const place = band.firstConcert ? [band.firstConcert.venue, band.firstConcert.city].filter(Boolean).join(", ") : "";
      return (
        <>
          {hasBand && (
            <>
              <Eyebrow>{band.name ? t("band.eyebrow", { band: band.name }) : t("band.eyebrowNoName")}</Eyebrow>
              <div className="flex gap-7">
                {band.rehearsals > 0 && <Stat value={band.rehearsals} label={t("band.rehearsals", { count: band.rehearsals })} size={76} />}
                {band.concerts > 0 && <Stat value={band.concerts} label={t("band.concerts", { count: band.concerts })} size={76} />}
                {band.jams > 0 && <Stat value={band.jams} label={t("band.jams", { count: band.jams })} size={76} />}
              </div>
              {band.firstConcert && (
                <p className="font-serif text-[19px] leading-snug">
                  {t("band.firstConcert", { date: formatDay(band.firstConcert.date, locale), place: place || "none" })}
                </p>
              )}
            </>
          )}
          {hasBand && hasFriends && <div className="my-2 h-px" style={{ background: "rgba(255,255,255,0.3)" }} />}
          {hasFriends && (
            <>
              <Eyebrow>{t("band.friendsEyebrow")}</Eyebrow>
              <div className="flex gap-7">
                {community.covers > 0 && <Stat value={community.covers} label={t("band.covers", { count: community.covers })} size={56} />}
                {community.challengesWon > 0 && <Stat value={community.challengesWon} label={t("band.challenges", { count: community.challengesWon })} size={56} />}
                {community.friendsAdded > 0 && <Stat value={community.friendsAdded} label={t("band.friends", { count: community.friendsAdded })} size={56} />}
              </div>
            </>
          )}
        </>
      );
    }

    case "end":
      return <EndScreen recap={recap} result={result} onRestart={onRestart} />;

    case "shortTime":
      return (
        <>
          <Eyebrow>{t("short.eyebrow")}</Eyebrow>
          <p className="font-serif text-[34px] leading-tight">{t("short.title")}</p>
          <div className="mt-2.5 flex gap-7">
            <Stat value={practice.sessions} label={t("short.sessions", { count: practice.sessions })} size={72} />
            <Stat value={practice.minutes} label={t("short.minutes", { count: practice.minutes })} size={72} />
            {recap.songsAdded > 0 && <Stat value={recap.songsAdded} label={t("short.songs", { count: recap.songsAdded })} size={72} />}
          </div>
          {recap.firstSong && (
            <p className="text-base leading-relaxed">
              {t.rich("short.firstSong", { title: recap.firstSong.title, strong: (chunks) => <strong>{chunks}</strong> })}
            </p>
          )}
        </>
      );

    case "shortEnd":
      return (
        <>
          <Eyebrow color={AMBER_LIGHT}>{t("short.nextEyebrow", { year: recap.year + 1 })}</Eyebrow>
          <p className="font-serif text-[30px] leading-tight">{t("short.nextBody")}</p>
          <div className="mt-3 flex flex-col gap-2.5">
            <Link
              href="/jouer?vue=agenda"
              className="flex h-[52px] items-center justify-center rounded-full text-base font-bold"
              style={{ background: AMBER_LIGHT, color: "#1e1b17" }}
            >
              {t("short.plan")}
            </Link>
            <button
              type="button"
              onClick={onRestart}
              className="h-12 rounded-full border text-[15px] font-semibold"
              style={{ borderColor: "#5e5850" }}
            >
              {t("end.restart")}
            </button>
          </div>
        </>
      );
  }
}

function EndScreen({ recap, result, onRestart }: { recap: YearRecap; result: YearRecapResult; onRestart: () => void }) {
  const t = useTranslations("yearRecap");
  const [shared, setShared] = useState(result.shared);
  const [feedPending, startFeed] = useTransition();
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleFeed = (next: boolean) => {
    setShared(next);
    setError(null);
    startFeed(async () => {
      const res = await setYearRecapShared(next, recap.year);
      if (!res.success) {
        setShared(!next);
        setError(t("end.feedFailed"));
      }
    });
  };

  const shareImage = async () => {
    setPreparing(true);
    setError(null);
    try {
      const response = await fetch(`/api/bilan/${recap.year}/image`);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const fileName = t("image.fileName", { year: recap.year });
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: t("metaTitle", { year: recap.year }) });
        } catch (shareError) {
          if ((shareError as Error).name !== "AbortError") throw shareError;
        }
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
      }
    } catch (shareError) {
      console.error("[year-recap] image:", shareError);
      setError(t("end.shareFailed"));
    } finally {
      setPreparing(false);
    }
  };

  const highlights = recapHighlights(recap).map((h) => ({ kind: h.kind, ...formatHighlight(h.kind, h.value, t) }));

  return (
    <>
      <Eyebrow color={AMBER_LIGHT}>{t("end.eyebrow", { year: recap.year })}</Eyebrow>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 rounded-[22px] p-[22px] text-white" style={{ background: AMBER }}>
        {highlights.map((h) => (
          <Stat key={h.kind} value={h.value} label={h.label} />
        ))}
        {(recap.songOfYear || recap.listening.favorite) && (
          <div className="col-span-2 flex flex-col gap-1 border-t pt-3 text-sm" style={{ borderColor: "rgba(255,255,255,0.35)" }}>
            {recap.songOfYear && (
              <span className="flex min-w-0 items-center gap-2">
                <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {t.rich("end.songLine", { title: recap.songOfYear.title, strong: (chunks) => <strong>{chunks}</strong> })}
                </span>
              </span>
            )}
            {recap.listening.favorite && (
              <span className="flex min-w-0 items-center gap-2">
                <Disc3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {t.rich("end.albumLine", { title: recap.listening.favorite.album, strong: (chunks) => <strong>{chunks}</strong> })}
                </span>
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={shareImage}
          disabled={preparing}
          className="flex h-[52px] items-center justify-center gap-2 rounded-full text-base font-bold disabled:opacity-70"
          style={{ background: AMBER_LIGHT, color: "#1e1b17" }}
        >
          <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
          {preparing ? t("end.preparing") : t("end.share")}
        </button>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            checked={shared}
            disabled={feedPending}
            onChange={(event) => toggleFeed(event.target.checked)}
            className="h-[22px] w-[22px]"
            style={{ accentColor: AMBER_LIGHT }}
          />
          {t("end.feed")}
        </label>
        {error && <p role="alert" className="text-sm" style={{ color: "#f2857c" }}>{error}</p>}
        <button
          type="button"
          onClick={onRestart}
          className="h-12 rounded-full border text-[15px] font-semibold"
          style={{ borderColor: "#5e5850" }}
        >
          {t("end.restart")}
        </button>
        <Link href="/jouer" className="p-2.5 text-center text-sm" style={{ color: AMBER_LIGHT }}>
          {t("end.nextGoal", { year: recap.year + 1 })}
        </Link>
      </div>
    </>
  );
}
