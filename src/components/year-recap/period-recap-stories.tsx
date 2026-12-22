"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { GoalsStory } from "@/components/goals/goals-story";
import { Cover } from "@/components/ui/cover";
import { useIntlLocale } from "@/i18n/intl-locale";
import { badgeLabel } from "@/lib/badges/catalog";
import { instrumentLabel } from "@/lib/instruments";
import { markPeriodRecapSeen } from "@/lib/actions/period-recap";
import { periodScreens, type PeriodRecapResult, type PeriodScreen } from "@/lib/period-recap";
import { recapHighlights } from "@/lib/year-recap";
import { formatHighlight, formatRecapDuration, formatRecapHours } from "@/lib/year-recap-format";
import {
  AMBER,
  AMBER_LIGHT,
  Big,
  Eyebrow,
  GREEN,
  SAND,
  Stat,
  StoriesFrame,
  THEME_AMBER,
  THEME_GREEN,
  THEME_INK,
  THEME_PAPER,
  formatDay,
  type StoryTheme,
} from "./stories-kit";

/*
 * Les bilans de la semaine et du mois : le lecteur du bilan de l'annee
 * (stories-kit), en cinq a sept ecrans. Le mois ajoute ses morceaux un
 * par un (Pro / Band).
 */

const THEMES: Record<PeriodScreen, StoryTheme> = {
  intro: THEME_INK,
  time: THEME_AMBER,
  progress: THEME_GREEN,
  song: THEME_PAPER,
  songs: THEME_INK,
  goals: THEME_AMBER,
  badges: THEME_INK,
  end: THEME_INK,
};

const TIER_RINGS = ["#b0703a", "#c9c1b4", AMBER_LIGHT];

function monthLabel(key: string, locale: string) {
  const [y, m] = key.split("-").map(Number);
  const name = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function PeriodRecapStories({ result, name }: { result: PeriodRecapResult; name: string }) {
  const t = useTranslations("periodRecap");
  const locale = useIntlLocale();
  const screens = useMemo(() => periodScreens(result.recap, result.kind, result.songs, result.goals.length), [result]);
  const [index, setIndex] = useState(0);
  const screen = screens[Math.min(index, screens.length - 1)];
  const month = result.kind === "month" ? monthLabel(result.key, locale) : "";

  useEffect(() => {
    markPeriodRecapSeen(result.kind, result.key).catch(console.error);
  }, [result.kind, result.key]);

  const label =
    result.kind === "week"
      ? t("metaWeek", { from: formatDay(result.first, locale), to: formatDay(result.last, locale) })
      : t("metaMonth", { month });

  return (
    <StoriesFrame
      count={screens.length}
      index={index}
      onIndex={setIndex}
      theme={THEMES[screen]}
      label={label}
      brand={result.kind === "week" ? t("brandWeek") : t("brandMonth", { month })}
      interactive={screen === "end"}
      contentKey={screen}
    >
      <Screen screen={screen} result={result} name={name} month={month} onRestart={() => setIndex(0)} />
    </StoriesFrame>
  );
}

function Screen({
  screen,
  result,
  name,
  month,
  onRestart,
}: {
  screen: PeriodScreen;
  result: PeriodRecapResult;
  name: string;
  month: string;
  onRestart: () => void;
}) {
  const t = useTranslations("periodRecap");
  const ty = useTranslations("yearRecap");
  const te = useTranslations("enums");
  const tb = useTranslations("badges");
  const locale = useIntlLocale();
  const { recap, kind, previous } = result;
  const week = kind === "week";

  switch (screen) {
    case "intro":
      return (
        <>
          <Eyebrow color={AMBER_LIGHT}>{week ? t("intro.eyebrowWeek") : t("intro.eyebrowMonth")}</Eyebrow>
          <Big size={week ? 64 : 84} color={AMBER_LIGHT}>
            {week ? t("intro.titleWeek", { from: formatDay(result.first, locale), to: formatDay(result.last, locale) }) : month}
          </Big>
          <p className="font-serif text-2xl leading-snug">{t("intro.body", { name: name || "none" })}</p>
          <span className="mt-6 text-sm" style={{ color: SAND }}>{t("intro.hint")}</span>
        </>
      );

    case "time": {
      const minutes = recap.practice.minutes;
      const delta = minutes - previous.minutes;
      const comparison =
        previous.minutes === 0
          ? t(week ? "time.firstWeek" : "time.firstMonth")
          : delta > 0
            ? t(week ? "time.upWeek" : "time.upMonth", { minutes: delta })
            : delta < 0
              ? t(week ? "time.downWeek" : "time.downMonth", { minutes: -delta })
              : t(week ? "time.sameWeek" : "time.sameMonth");
      return (
        <>
          <Eyebrow>{t("time.eyebrow")}</Eyebrow>
          <div className="flex items-baseline gap-2">
            <Big size={160}>{minutes >= 60 ? Math.floor(minutes / 60) : minutes}</Big>
            <Big size={56}>{minutes >= 60 ? ty("duration.hoursUnit") : ty("duration.minutesUnit")}</Big>
          </div>
          {minutes >= 60 && minutes % 60 > 0 && <span className="-mt-2 text-lg">{formatRecapDuration(minutes, ty)}</span>}
          <p className="font-serif text-xl leading-snug">{comparison}</p>
          <div className="mt-2 flex gap-7">
            <Stat value={recap.practice.sessions} label={t("time.sessions", { count: recap.practice.sessions })} />
            <Stat value={recap.practice.days} label={t("time.days", { count: recap.practice.days })} />
          </div>
        </>
      );
    }

    case "progress": {
      const best = recap.progress.best;
      return (
        <>
          <Eyebrow>{t("progress.eyebrow")}</Eyebrow>
          <div className="flex gap-7">
            {recap.progress.bpmGained > 0 && <Stat value={`+${recap.progress.bpmGained}`} label={t("progress.bpm")} size={96} />}
            {recap.mastered.count > 0 && (
              <Stat value={recap.mastered.count} label={t("progress.mastered", { count: recap.mastered.count })} size={96} />
            )}
          </div>
          {best && (
            <div className="mt-4 flex flex-col gap-2.5 rounded-[18px] p-[18px]" style={{ background: "rgba(255,255,255,0.12)" }}>
              <span className="text-[13px] font-bold">{t("progress.best")}</span>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-bold">{best.title}</div>
                  <div className="truncate text-[13px]">
                    {[best.artist, instrumentLabel({ instrument: best.instrument, custom_label: null }, te).toLowerCase()].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="flex shrink-0 items-baseline gap-2">
                  <Big size={30}>{best.from}</Big>
                  <ArrowRight className="h-4 w-5 self-center" aria-hidden="true" />
                  <Big size={44}>{best.to}</Big>
                </div>
              </div>
            </div>
          )}
        </>
      );
    }

    case "song": {
      const song = recap.songOfYear!;
      return (
        <>
          <Eyebrow color={AMBER}>{week ? t("song.eyebrowWeek") : t("song.eyebrowMonth")}</Eyebrow>
          <Cover src={song.cover_url} className="h-[180px] w-[180px] rounded-[14px]" priority />
          <Big size={60}>{song.title}</Big>
          {song.artist && <span className="-mt-2 text-base">{song.artist}</span>}
          <div className="flex gap-7">
            <Stat value={formatRecapDuration(song.minutes, ty)} label={t("song.time")} size={44} />
            <Stat value={song.sessions} label={t("song.sessions", { count: song.sessions })} size={44} />
          </div>
          {song.record && (
            <p className="font-serif text-lg leading-snug">
              {t("song.record", { bpm: song.record.bpm, date: formatDay(song.record.date, locale) })}
            </p>
          )}
        </>
      );
    }

    case "songs":
      return (
        <>
          <Eyebrow color={AMBER_LIGHT}>{t("songs.eyebrow")}</Eyebrow>
          <ul className="flex flex-col gap-3">
            {result.songs.map((song) => (
              <li key={song.id} className="flex items-center gap-3">
                <Cover src={song.cover_url} className="h-12 w-12 rounded-md" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-bold">{song.title}</div>
                  <div className="truncate text-[13px]" style={{ color: SAND }}>
                    {song.firstBpm && song.bestBpm && song.bestBpm > song.firstBpm
                      ? t("songs.tempo", { from: song.firstBpm, to: song.bestBpm })
                      : song.bestBpm
                        ? t("songs.best", { bpm: song.bestBpm })
                        : song.artist}
                  </div>
                </div>
                <Big size={26}>{formatRecapDuration(song.minutes, ty)}</Big>
              </li>
            ))}
          </ul>
        </>
      );

    case "goals":
      return <GoalsStory goals={result.goals} />;

    case "badges":
      return (
        <>
          <Eyebrow color={AMBER_LIGHT}>{t("badges.eyebrow", { count: recap.badges.count })}</Eyebrow>
          <Big size={130}>{recap.badges.count}</Big>
          <ul className="flex flex-col gap-2.5">
            {recap.badges.list.map((badge) => (
              <li key={badge.badge_id} className="flex items-center gap-3">
                <span
                  className="h-[30px] w-[30px] shrink-0 rounded-full border-[3px]"
                  style={{ borderColor: TIER_RINGS[Math.min(badge.level, 3) - 1] }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-base font-semibold">
                  {badgeLabel(badge.badge_id, badge.level, result.primaryInstrument, tb)}
                </span>
              </li>
            ))}
          </ul>
        </>
      );

    case "end": {
      const highlights = recapHighlights(recap).map((h) => ({ kind: h.kind, ...formatHighlight(h.kind, h.value, ty) }));
      return (
        <>
          <Eyebrow color={AMBER_LIGHT}>{week ? t("end.eyebrowWeek") : t("end.eyebrowMonth")}</Eyebrow>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 rounded-[22px] p-[22px] text-white" style={{ background: week ? AMBER : GREEN }}>
            {highlights.map((h) => (
              <Stat key={h.kind} value={h.value} label={h.label} />
            ))}
            {recap.songOfYear && (
              <div className="col-span-2 border-t pt-3 text-sm" style={{ borderColor: "rgba(255,255,255,0.35)" }}>
                {t.rich(week ? "end.songLineWeek" : "end.songLineMonth", {
                  title: recap.songOfYear.title,
                  duration: formatRecapHours(recap.songOfYear.minutes, ty),
                  strong: (chunks) => <strong>{chunks}</strong>,
                })}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2.5">
            <Link
              href="/jouer"
              className="flex h-[52px] items-center justify-center rounded-full text-base font-bold"
              style={{ background: AMBER_LIGHT, color: "#1e1b17" }}
            >
              {t("end.play")}
            </Link>
            <Link
              href="/jouer?vue=agenda"
              className="flex h-12 items-center justify-center rounded-full border text-[15px] font-semibold"
              style={{ borderColor: "#5e5850" }}
            >
              {t("end.planWeek")}
            </Link>
            <button type="button" onClick={onRestart} className="p-2.5 text-center text-sm" style={{ color: AMBER_LIGHT }}>
              {t("end.restart")}
            </button>
          </div>
        </>
      );
    }
  }
}
