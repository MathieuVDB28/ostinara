"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Flame, Mic, Trophy, TrendingUp, X } from "lucide-react";
import { useIntlLocale } from "@/i18n/intl-locale";
import { BadgeMedal } from "@/components/badges/badge-medal";
import { SessionGoals } from "@/components/goals/session-goals";
import { LevelGainCard } from "@/components/level/level-card";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import { badgeLabel } from "@/lib/badges/catalog";
import { instrumentLabel } from "@/lib/instruments";
import { getSessionDebrief } from "@/lib/actions/session-debrief";
import { createPlannedSession } from "@/lib/actions/planned-sessions";
import { tempoGain, type DebriefTempo, type SessionDebrief } from "@/lib/session-debrief";
import { announcePlanLimit } from "@/components/subscription/plan-limit-notice";

interface Props {
  sessionKey: string;
  onClose: () => void;
}

/**
 * Le bilan qui suit une session enregistree au chrono : records battus,
 * semaine, serie, badge le plus proche, suite proposee. Plein ecran sur
 * telephone, en panneau centre sur ordi. Style Atelier (chiffres condenses).
 */
export function SessionDebriefSheet({ sessionKey, onClose }: Props) {
  const t = useTranslations("sessionDebrief");
  const [debrief, setDebrief] = useState<SessionDebrief | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    getSessionDebrief(sessionKey)
      .then((result) => {
        if (!alive) return;
        if (result) setDebrief(result);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [sessionKey]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[65] flex justify-center bg-background/95 backdrop-blur-sm lg:items-center lg:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("eyebrow")}
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-background px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+16px)] lg:h-auto lg:max-h-full lg:rounded-3xl lg:border lg:border-border lg:shadow-xl"
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{t("eyebrow")}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-border text-muted-foreground hover:bg-accent"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {!debrief && !failed && <p className="py-16 text-center text-sm text-muted-foreground">{t("loading")}</p>}
        {failed && (
          <div className="flex flex-col gap-4 py-12 text-center">
            <p className="text-sm text-muted-foreground">{t("loadFailed")}</p>
            <button type="button" onClick={onClose} className="mx-auto h-12 rounded-full bg-primary px-6 font-bold text-primary-foreground">
              {t("finish")}
            </button>
          </div>
        )}
        {debrief && <DebriefContent debrief={debrief} onClose={onClose} />}
      </div>
    </div>
  );
}

function Num({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`font-display font-bold leading-none tabular-nums ${className}`}>{children}</span>;
}

function DebriefContent({ debrief, onClose }: { debrief: SessionDebrief; onClose: () => void }) {
  const t = useTranslations("sessionDebrief");
  const te = useTranslations("enums");
  const tb = useTranslations("badges");
  const locale = useIntlLocale();
  const { records, others, week, streak, badge, takeSong } = debrief;
  const top = records[0];

  const title =
    records.length > 1 ? t("titleRecords", { count: records.length }) : records.length === 1 ? t("titleRecord") : t("titleDone");

  return (
    <div className="mt-2 flex flex-col gap-5">
      <section className="flex flex-col gap-1.5">
        <h2 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h2>
        <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-2">
          <Fact value={debrief.minutes} label={t("minutes", { count: debrief.minutes })} />
          {debrief.songCount > 0 && <Fact value={debrief.songCount} label={t("songs", { count: debrief.songCount })} />}
          {debrief.exerciseCount > 0 && <Fact value={debrief.exerciseCount} label={t("exercises", { count: debrief.exerciseCount })} />}
          <div className="flex flex-col justify-end">
            <span className="text-[13px] font-semibold">{instrumentLabel({ instrument: debrief.instrument, custom_label: null }, te)}</span>
            <span className="text-xs text-muted-foreground">{t("instrument")}</span>
          </div>
        </div>
      </section>

      {top && (
        <section aria-label={t("record")} className="flex flex-col gap-3 rounded-[20px] border-2 border-primary bg-card p-[18px]">
          <span className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.06em] text-primary">
            <Trophy className="h-[18px] w-[18px]" aria-hidden="true" />
            {t("record")}
          </span>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-[17px] font-bold">{top.title}</div>
              <div className="truncate text-[13px] text-muted-foreground">{top.subtitle ?? t("exercise")}</div>
            </div>
            <div className="shrink-0 text-right">
              <Num className="text-5xl">{top.bpm}</Num>
              <span className="text-sm text-muted-foreground"> {t("bpm")}</span>
              <div className="text-sm font-bold text-success">{t("gainSince", { gain: tempoGain(top) })}</div>
            </div>
          </div>
          {debrief.curve ? (
            <TempoCurve curve={debrief.curve} locale={locale} />
          ) : (
            top.kind === "song" && !debrief.isPaid && (
              <ProUpsell source="tempo_curve" compact feature={t("curveUpsell")} description={t("curveUpsellBody")} />
            )
          )}
        </section>
      )}

      {(records.length > 1 || others.length > 0) && (
        <section aria-label={t("otherTempos")} className="rounded-2xl border border-border bg-card px-4">
          {[...records.slice(1), ...others].map((tempo, i, list) => (
            <TempoLine key={`${tempo.kind}-${tempo.id}`} tempo={tempo} last={i === list.length - 1} />
          ))}
        </section>
      )}

      <section aria-label={t("advancing")} className="flex flex-col gap-2.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{t("advancing")}</span>
        <WeekCard week={week} />
        {debrief.goals.length > 0 && <SessionGoals gains={debrief.goals} />}
        {debrief.level && debrief.level.gained > 0 && (
          <LevelGainCard
            instrument={debrief.instrument}
            before={debrief.level.before}
            after={debrief.level.after}
            gained={debrief.level.gained}
          />
        )}
        <div className={`grid gap-2.5 ${badge ? "grid-cols-2" : "grid-cols-1"}`}>
          <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-3.5">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {t("streak")}
            </span>
            <div className="flex items-baseline gap-1.5">
              <Num className="text-[32px]">{streak.current}</Num>
              {streak.current > streak.before && <span className="text-[13px] font-bold text-success">+{streak.current - streak.before}</span>}
            </div>
            <span className="text-xs text-muted-foreground">{t("streakDays", { count: streak.current, longest: streak.longest })}</span>
          </div>
          {badge && (
            <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-3.5">
              <span className="truncate text-xs text-muted-foreground">{badgeLabel(badge.id, badge.level, debrief.instrument, tb)}</span>
              <div className="flex items-baseline gap-1.5">
                <Num className="text-[32px]">{badge.value}</Num>
                <span className="text-[13px] text-muted-foreground">/ {badge.next}</span>
              </div>
              <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                {t("badgeLeft", { left: badge.next - badge.value })}
                <BadgeMedal badgeId={badge.id} level={badge.level - 1} size="sm" className="-my-2" />
              </span>
            </div>
          )}
        </div>
      </section>

      <NextTime debrief={debrief} />

      <section className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="flex h-[52px] items-center justify-center rounded-full bg-primary text-base font-bold text-primary-foreground"
        >
          {t("finish")}
        </button>
        {takeSong && (
          <Link
            href={`/biblio?song=${takeSong.id}&onglet=prises`}
            onClick={onClose}
            className="flex h-12 items-center justify-center gap-2 rounded-full border border-border text-[15px] font-semibold hover:bg-accent"
          >
            <Mic className="h-[18px] w-[18px]" aria-hidden="true" />
            {takeSong.moment === "start"
              ? t("keepTakeStart")
              : takeSong.moment === "end"
                ? t("keepTakeEnd")
                : takeSong.bpm
                  ? t("keepTake", { bpm: takeSong.bpm })
                  : t("keepTakeNoBpm", { title: takeSong.title })}
          </Link>
        )}
        {takeSong?.moment === "start" && (
          <span className="text-center text-xs text-muted-foreground">{t("takeStartHint")}</span>
        )}
        <span className="text-center text-xs text-muted-foreground">{t("editLater")}</span>
      </section>
    </div>
  );
}

function Fact({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <Num className="text-4xl">{value}</Num>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function TempoLine({ tempo, last }: { tempo: DebriefTempo; last: boolean }) {
  const t = useTranslations("sessionDebrief");
  const gain = tempoGain(tempo);
  let delta: React.ReactNode;
  if (gain > 0) delta = <span className="text-[13px] font-bold text-success">+{gain}</span>;
  else if (tempo.previous === null) delta = <span className="text-[13px] text-muted-foreground">{t("firstTempo")}</span>;
  else if (tempo.bpm === tempo.previous) delta = <span className="text-[13px] text-muted-foreground">{t("stable")}</span>;
  else delta = <span className="text-[13px] text-muted-foreground">{t("below", { gap: tempo.previous - tempo.bpm })}</span>;

  return (
    <div className={`flex items-center justify-between gap-3 py-2.5 ${last ? "" : "border-b border-border"}`}>
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold">{tempo.title}</div>
        <div className="truncate text-xs text-muted-foreground">
          {tempo.previous !== null ? t("previousBest", { bpm: tempo.previous }) : tempo.kind === "exercise" ? t("exercise") : tempo.subtitle}
        </div>
      </div>
      <div className="flex shrink-0 items-baseline gap-1.5">
        <Num className="text-[22px]">{tempo.bpm}</Num>
        {delta}
      </div>
    </div>
  );
}

function TempoCurve({ curve, locale }: { curve: NonNullable<SessionDebrief["curve"]>; locale: string }) {
  const t = useTranslations("sessionDebrief");
  const values = curve.points.map((p) => p.bpm);
  const max = Math.max(...values, curve.target ?? 0);
  const min = Math.min(...values);
  const span = Math.max(max - min, 1);
  const y = (bpm: number) => 56 - ((bpm - min) / span) * 46;
  const x = (i: number) => 8 + (i * 304) / Math.max(curve.points.length - 1, 1);
  const first = curve.points[0];
  const formatDay = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const last = curve.points[curve.points.length - 1];

  return (
    <>
      <svg
        role="img"
        aria-label={t("curveLabel", { title: curve.title, points: values.join(", ") })}
        width="100%"
        height="64"
        viewBox="0 0 320 64"
        preserveAspectRatio="none"
        className="text-primary"
      >
        {curve.target && curve.target <= max && (
          <line x1="0" x2="320" y1={y(curve.target)} y2={y(curve.target)} className="stroke-border" strokeDasharray="4 4" />
        )}
        <polyline
          points={curve.points.map((p, i) => `${x(i)},${y(p.bpm)}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={x(curve.points.length - 1)} cy={y(last.bpm)} r="4.5" fill="currentColor" />
      </svg>
      <div className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span>{t("curveFrom", { date: formatDay(first.day), bpm: first.bpm })}</span>
        {curve.target && <span>{t("curveTarget", { bpm: curve.target })}</span>}
      </div>
    </>
  );
}

function WeekCard({ week }: { week: SessionDebrief["week"] }) {
  const t = useTranslations("sessionDebrief");
  const strong = (chunks: React.ReactNode) => <strong>{chunks}</strong>;
  const total = week.goal ?? Math.max(week.minutes, week.lastWeek, 1);
  const before = Math.max(week.minutes - week.added, 0);
  const pct = (v: number) => `${Math.min(100, Math.round((v / total) * 100))}%`;

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border bg-card px-4 py-3.5">
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-semibold">{t("week")}</span>
        <span>
          {week.goal
            ? t.rich("weekGoal", { minutes: week.minutes, goal: week.goal, strong })
            : t.rich("weekMinutes", { minutes: week.minutes, strong })}
        </span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-muted">
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary/45" style={{ width: pct(week.minutes) }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: pct(before) }} />
      </div>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
        {t("weekAdded", { added: week.added })}
        {" · "}
        {week.goal
          ? week.minutes >= week.goal
            ? t("weekDone")
            : t("weekLeft", { left: week.goal - week.minutes })
          : t("weekVsLast", { minutes: week.lastWeek })}
      </span>
    </div>
  );
}

function NextTime({ debrief }: { debrief: SessionDebrief }) {
  const t = useTranslations("sessionDebrief");
  const locale = useIntlLocale();
  const [planned, setPlanned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { suggestion, plan } = debrief;

  // Demain, a l'heure pleine de maintenant.
  const [tomorrow] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setMinutes(0, 0, 0);
    return date;
  });
  const time = tomorrow.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });

  let text: string;
  switch (suggestion.kind) {
    case "raise":
      text = suggestion.target
        ? t("raiseTarget", { title: suggestion.title, bpm: suggestion.bpm, target: suggestion.target })
        : t("raise", { title: suggestion.title, bpm: suggestion.bpm });
      break;
    case "targetReached":
      text = t("targetReached", { title: suggestion.title });
      break;
    case "noteTempo":
      text = t("noteTempo", { title: suggestion.title });
      break;
    default:
      text = t("keepGoing");
  }

  const planTomorrow = () => {
    if (!plan || planned) return;
    setError(null);
    startTransition(async () => {
      const result = await createPlannedSession({
        title: plan.title || t("planTitle"),
        starts_at: tomorrow.toISOString(),
        duration_minutes: plan.minutes,
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        instrument: debrief.instrument,
        items: plan.songId
          ? [
              {
                item_type: "song",
                song_id: plan.songId,
                song_title: plan.songTitle ?? undefined,
                song_artist: plan.songArtist ?? undefined,
                song_cover_url: plan.songCover ?? undefined,
                bpm: plan.bpm ?? undefined,
              },
            ]
          : [],
        remind_minutes: 15,
      });
      if (result.success) setPlanned(true);
      else {
        setError(result.error ?? t("planFailed"));
        announcePlanLimit(result);
      }
    });
  };

  return (
    <section aria-label={t("next")} className="flex flex-col gap-3 rounded-[20px] bg-foreground p-[18px] text-background">
      <span className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-80">{t("next")}</span>
      <p className="font-serif text-[17px] leading-snug">{text}</p>
      {plan && (
        <button
          type="button"
          onClick={planTomorrow}
          disabled={pending || planned}
          className={`h-12 rounded-full border text-[15px] font-bold transition-colors disabled:cursor-default ${
            planned ? "border-success bg-success text-success-foreground" : "border-background/50 hover:bg-background/10"
          }`}
        >
          {planned ? t("planned", { time }) : t("planTomorrow", { time })}
        </button>
      )}
      {error && <p role="alert" className="text-sm opacity-90">{error}</p>}
    </section>
  );
}
