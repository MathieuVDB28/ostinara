import Link from "next/link";
import { useTranslations } from "next-intl";
import { Flame, Play, TrendingDown, TrendingUp } from "lucide-react";
import { useIntlLocale } from "@/i18n/intl-locale";
import { BadgeMedal } from "@/components/badges/badge-medal";
import { Cover } from "@/components/ui/cover";
import { badgeLabel } from "@/lib/badges/catalog";
import type { HomeProgress } from "@/lib/home-progress";
import type { GoalView } from "@/lib/goals-server";
import { GoalsBlock } from "@/components/goals/goals-block";
import type { MyLevel } from "@/lib/level-server";
import { LevelCard } from "@/components/level/level-card";

type T = ReturnType<typeof useTranslations<"home">>;

/*
 * « Ou j'en suis » : la progression en tete de l'accueil (style Atelier,
 * chiffres condenses). Ordre : la semaine, mes objectifs, le mois, le morceau le plus
 * proche de son tempo, le prochain badge, puis la session a lancer.
 */

function duration(minutes: number, t: T) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("progress.durationMinutes", { minutes: rest });
  if (rest === 0) return t("progress.durationHoursOnly", { hours });
  return t("progress.durationHours", { hours, minutes: String(rest).padStart(2, "0") });
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
      {children}
    </span>
  );
}

const card = "rounded-[20px] border border-border bg-card p-[18px]";

export function ProgressBlocks({ progress, goals, day, streak, level }: { progress: HomeProgress; goals: GoalView[]; day: string; streak: number; level: MyLevel | null }) {
  return (
    <div className="flex flex-col gap-5">
      {level && <LevelCard instrument={level.instrument} info={level} href="/profil" />}
      <WeekCard week={progress.week} streak={streak} />
      <GoalsBlock goals={goals} today={day} card />
      <MonthRow month={progress.month} />
      {progress.almost && <AlmostCard almost={progress.almost} />}
      {progress.badge && <BadgeCard badge={progress.badge} />}
      {progress.suggestion && <SuggestedSession suggestion={progress.suggestion} />}
    </div>
  );
}

function WeekCard({ week, streak }: { week: HomeProgress["week"]; streak: number }) {
  const t = useTranslations("home");
  const locale = useIntlLocale();
  const max = Math.max(...week.days, 30);
  const playedDays = week.days.filter((m) => m > 0).length;
  const left = week.goal ? Math.max(week.goal - week.minutes, 0) : null;
  // Lundi 2026-01-05 : de quoi nommer les jours dans la langue de l'app.
  const dayName = (i: number, style: "narrow" | "long") =>
    new Date(Date.UTC(2026, 0, 5 + i)).toLocaleDateString(locale, { weekday: style, timeZone: "UTC" });

  return (
    <section aria-labelledby="home-week" className={`${card} flex flex-col gap-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="home-week"><Eyebrow>{t("progress.weekTitle")}</Eyebrow></h2>
          <div className="flex items-baseline gap-1.5">
            <span className="tabular font-display text-[44px] font-bold leading-none">{week.minutes}</span>
            <span className="text-[15px] text-muted-foreground">
              {week.goal ? t("progress.weekGoal", { goal: week.goal }) : t("progress.weekMinutes")}
            </span>
          </div>
        </div>
        <Link href="/profil" className="flex flex-col items-end gap-1 rounded-lg">
          <Eyebrow>{t("progress.streak")}</Eyebrow>
          <span className="flex items-center gap-1 text-primary">
            <Flame className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <span className="tabular font-display text-[32px] font-bold leading-none text-foreground">{streak}</span>
            <span className="text-[13px] text-muted-foreground">{t("progress.streakDays", { count: streak })}</span>
          </span>
        </Link>
      </div>

      <div className="grid grid-cols-7 items-end gap-1.5">
        {week.days.map((minutes, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <div className="flex h-14 w-full items-end overflow-hidden rounded-lg bg-accent">
              <div
                className={`w-full rounded-lg ${i === week.today ? "bg-primary" : "bg-primary/45"}`}
                style={{ height: `${Math.round((minutes / max) * 100)}%` }}
              />
            </div>
            <span
              className={`text-xs ${i === week.today ? "font-bold text-foreground" : "text-muted-foreground"}`}
              aria-label={t("progress.dayLabel", { day: dayName(i, "long"), minutes })}
            >
              {dayName(i, "narrow")}
            </span>
          </div>
        ))}
      </div>

      <p className="text-sm text-secondary-foreground">
        {left !== null
          ? left > 0
            ? t.rich("progress.weekLeft", { left, strong: (c) => <strong>{c}</strong> })
            : t("progress.weekDone")
          : t("progress.weekNoGoal", { count: playedDays })}{" "}
        {t("progress.streakNote")}
      </p>
    </section>
  );
}

function MonthRow({ month }: { month: HomeProgress["month"] }) {
  const t = useTranslations("home");
  const up = month.minutes >= month.lastMonthMinutes;
  return (
    <section aria-labelledby="home-month" className="flex flex-col gap-2.5">
      <h2 id="home-month"><Eyebrow>{t("progress.monthTitle")}</Eyebrow></h2>
      <dl className="grid grid-cols-3 gap-2.5">
        <div className="flex flex-col-reverse gap-0.5 rounded-2xl border border-border bg-card px-3 py-3.5">
          <dt className="text-xs text-muted-foreground">{t("progress.bpmGained")}</dt>
          <dd className={`tabular font-display text-[32px] font-bold leading-none ${month.bpmGained > 0 ? "text-success" : ""}`}>
            {month.bpmGained > 0 ? `+${month.bpmGained}` : 0}
          </dd>
        </div>
        <div className="flex flex-col-reverse gap-0.5 rounded-2xl border border-border bg-card px-3 py-3.5">
          <dt className="text-xs text-muted-foreground">{t("progress.mastered", { count: month.mastered })}</dt>
          <dd className="tabular font-display text-[32px] font-bold leading-none">{month.mastered}</dd>
        </div>
        <div className="flex flex-col-reverse gap-0.5 rounded-2xl border border-border bg-card px-3 py-3.5">
          <dt className="text-xs text-muted-foreground">{t("progress.played")}</dt>
          <dd className="tabular truncate font-display text-[32px] font-bold leading-none">{duration(month.minutes, t)}</dd>
        </div>
      </dl>
      {(month.minutes > 0 || month.lastMonthMinutes > 0) && (
        <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          {up ? <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" /> : <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />}
          {t("progress.vsLastMonth", { duration: duration(month.lastMonthMinutes, t) })}
        </p>
      )}
    </section>
  );
}

function AlmostCard({ almost }: { almost: NonNullable<HomeProgress["almost"]> }) {
  const t = useTranslations("home");
  const locale = useIntlLocale();
  const goal = almost.goal;
  const goalDate = goal
    ? new Date(`${goal.date}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" })
    : "";
  const goalKey = goal
    ? ({ onTrack: "goalAhead", behind: "goalBehind", reached: "goalReached", overdue: "goalOverdue", unknown: "goalUnknown" } as const)[goal.status]
    : null;

  return (
    <section aria-labelledby="home-almost" className={`${card} flex flex-col gap-3.5`}>
      <h2 id="home-almost"><Eyebrow>{t("progress.almostTitle")}</Eyebrow></h2>
      <Link href={`/jouer?song=${almost.song.id}`} className="flex items-center gap-3.5 rounded-lg">
        <Cover src={almost.song.cover_url} className="h-16 w-16 rounded-[10px]" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-bold">{almost.song.title}</span>
          {almost.song.artist && <span className="block truncate text-[13px] text-muted-foreground">{almost.song.artist}</span>}
        </span>
        <span className="shrink-0 text-right">
          <span className="tabular font-display text-[30px] font-bold leading-none">{almost.best}</span>
          <span className="text-[13px] text-muted-foreground"> / {almost.target}</span>
          <span className="block text-[11px] text-muted-foreground">BPM</span>
        </span>
      </Link>
      {/* Les douze frettes de Frets, en pleine largeur. */}
      <div className="grid grid-cols-12 gap-[3px]">
        <span className="sr-only">{t("progress.almostFrets", { best: almost.best, target: almost.target })}</span>
        {Array.from({ length: 12 }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={`h-3 rounded-[3px] ${i < Math.round((almost.percent / 100) * 12) ? "bg-primary" : "bg-muted"}`}
          />
        ))}
      </div>
      {goal && goalKey && (
        <p className={`flex items-center gap-2 text-[13px] font-semibold ${goal.status === "behind" || goal.status === "overdue" ? "text-muted-foreground" : "text-success"}`}>
          <TrendingUp className="h-4 w-4" aria-hidden="true" />
          {t(`progress.${goalKey}`, { date: goalDate })}
        </p>
      )}
    </section>
  );
}

function BadgeCard({ badge }: { badge: NonNullable<HomeProgress["badge"]> }) {
  const t = useTranslations("home");
  const tb = useTranslations("badges");
  const percent = Math.round((badge.value / badge.next) * 100);
  return (
    <section aria-labelledby="home-badge">
      <Link href="/profil/badges" className="flex items-center gap-3.5 rounded-2xl border border-border bg-card px-4 py-3.5">
        <BadgeMedal badgeId={badge.id} level={badge.level - 1} size="sm" />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex justify-between gap-2">
            <span id="home-badge" className="truncate text-sm font-bold">{badgeLabel(badge.id, badge.level, null, tb)}</span>
            <span className="tabular shrink-0 text-[13px] text-muted-foreground">{badge.value} / {badge.next}</span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span className="block h-full bg-primary" style={{ width: `${percent}%` }} />
          </span>
          <span className="text-xs text-muted-foreground">
            <span className="sr-only">{t("progress.badgeTitle")} : </span>
            {t("progress.badgeLeft", { left: badge.next - badge.value })}
          </span>
        </span>
      </Link>
    </section>
  );
}

function SuggestedSession({ suggestion }: { suggestion: NonNullable<HomeProgress["suggestion"]> }) {
  const t = useTranslations("home");
  const tp = useTranslations("paths");
  const source =
    suggestion.source === "path"
      ? tp("homeSource", { name: suggestion.routineName ?? "", day: suggestion.pathDay ?? 1, total: suggestion.pathTotal ?? 1 })
      : suggestion.source === "routine"
      ? t("progress.sourceRoutine", { name: suggestion.routineName ?? "" })
      : suggestion.source === "plan"
        ? t("progress.sourcePlan")
        : suggestion.source === "tempo"
          ? t("progress.sourceTempo")
          : t("progress.sourceLast");

  return (
    <section aria-labelledby="home-session" className="flex flex-col gap-3.5 rounded-[20px] bg-foreground p-5 text-background">
      <h2 id="home-session" className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-80">
        {t("progress.sessionTitle", { minutes: suggestion.minutes })}
      </h2>
      <ul className="flex flex-col gap-2 text-sm">
        {suggestion.items.slice(0, 5).map((item, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="min-w-0 truncate">
              {item.bpm ? t("progress.sessionAtBpm", { title: item.title, bpm: item.bpm }) : item.title}
            </span>
            {item.minutes ? <span className="tabular shrink-0 font-display text-[17px] font-bold">{t("progress.minutesShort", { minutes: item.minutes })}</span> : null}
          </li>
        ))}
      </ul>
      <Link
        href={suggestion.href}
        className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-background text-base font-bold text-foreground transition-opacity hover:opacity-90"
      >
        <Play className="h-[18px] w-[18px] fill-current" aria-hidden="true" />
        {t("progress.sessionPlay")}
      </Link>
      <span className="text-center text-xs opacity-75">{source}</span>
    </section>
  );
}
