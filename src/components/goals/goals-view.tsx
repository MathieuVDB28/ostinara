"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ChevronLeft, Play, Plus, Share2 } from "lucide-react";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import { useIntlLocale } from "@/i18n/intl-locale";
import { deleteGoal, extendGoal, setFreeGoalDone, setGoalShared } from "@/lib/actions/goals";
import { goalAmount, goalDate, goalDuration, goalName } from "@/lib/goal-format";
import { FREE_GOAL_LIMIT, isTempoKind, needsSong, periodOptions, suggestTarget } from "@/lib/goals";
import type { GoalView } from "@/lib/goals-server";
import { instrumentLabel } from "@/lib/instruments";
import { dayNumber, parisDay } from "@/lib/streak";
import { GOAL_ICONS, GoalFrets, backLink, eyebrow, primaryButton, secondaryButton } from "./goal-parts";
import type { GoalKind } from "@/types";
import { pricingHref } from "@/lib/usage-features";

/*
 * Mes objectifs (/jouer/objectifs) : la liste, et la fiche d'un objectif.
 * Style Atelier : filets, chiffres condenses, frettes.
 */

const STARTERS: GoalKind[] = ["minutes", "days", "mastered"];

export function GoalsList({ goals, isPaid, today }: { goals: GoalView[]; isPaid: boolean; today: string }) {
  const t = useTranslations("goals");
  const tn = useTranslations("nav");
  const locale = useIntlLocale();

  const running = goals.filter((g) => g.status === "running");
  const upcoming = goals.filter((g) => g.status === "upcoming");
  const closedOn = (g: GoalView) => (g.reached_at ? parisDay(g.reached_at) : g.end_date);
  const done = goals
    .filter((g) => g.status === "reached" || g.status === "ended")
    .sort((a, b) => closedOn(b).localeCompare(closedOn(a)));
  const full = !isPaid && running.length + upcoming.length >= FREE_GOAL_LIMIT;

  const section = (title: string, rows: GoalView[]) =>
    rows.length > 0 && (
      <section>
        <h2 className={`flex justify-between border-b border-border pb-2 ${eyebrow}`}>
          <span>{title}</span>
          <span>{rows.length}</span>
        </h2>
        <ul>
          {rows.map((goal) => (
            <li key={goal.id} className="border-b border-border">
              <GoalRow goal={goal} today={today} />
            </li>
          ))}
        </ul>
      </section>
    );

  // Des idees pour le mois en cours, ou le prochain quand il est bien entame.
  const month = periodOptions("month", today)[Number(today.slice(8)) <= 15 ? 0 : 1];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/jouer" className={backLink}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {tn("play")}
        </Link>
        <h1 className="font-display text-4xl font-bold uppercase leading-none">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{goals.length ? t("lead") : t("emptyLead")}</p>
      </div>

      {goals.length === 0 && (
        <section>
          <h2 className={`border-b border-border pb-2 ${eyebrow}`}>{t("start")}</h2>
          <ul>
            {STARTERS.map((kind) => {
              const Icon = GOAL_ICONS[kind];
              const target_value = suggestTarget(kind, month, 0, today);
              return (
                <li key={kind} className="border-b border-border">
                  <Link href={`/jouer/objectifs/nouveau?type=${kind}`} className="flex min-h-[56px] items-center gap-3 hover:bg-accent">
                    <Icon className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-[15px] font-semibold">
                      {goalName({ kind, target_value, title: null, item_title: null, period_kind: "month", start_date: month.start, end_date: month.end }, today, locale, t)}
                    </span>
                    <Plus className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!full && (
        <Link href="/jouer/objectifs/nouveau" className={primaryButton}>
          <Plus className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          {goals.length ? t("new") : t("createMine")}
        </Link>
      )}

      {section(t("section.running"), running)}
      {section(t("section.upcoming"), upcoming)}
      {full && <ProUpsell source="goals" feature={t("pro.limit")} description={t("pro.limitText")} />}
      {section(t("section.done"), done)}
    </div>
  );
}

/** Le chiffre d'un objectif en cours : « 14 h 20 / 20 h », « 76 / 84 BPM », « 60 % ». */
export function Reading({ goal, big = false }: { goal: GoalView; big?: boolean }) {
  const t = useTranslations("goals");
  const small = big ? "text-2xl text-muted-foreground" : "text-base text-muted-foreground";
  // Aucun tempo note : la cible seule, « 0 BPM » ne voudrait rien dire.
  if (isTempoKind(goal.kind) && goal.current === 0) {
    return (
      <span className={`tabular whitespace-nowrap font-display font-bold leading-none ${big ? "text-[64px]" : "text-2xl"}`}>
        {goal.target_value}
        <span className={small}> BPM</span>
      </span>
    );
  }
  const value = goal.kind === "song" ? goal.percent : goal.kind === "minutes" ? goalDuration(goal.current, t) : goal.current;
  const unit =
    goal.kind === "song"
      ? " %"
      : ` / ${big || goal.kind === "minutes" || isTempoKind(goal.kind) || goal.kind === "bpm" ? goalAmount(goal.kind, goal.target_value, t) : goal.target_value}`;
  return (
    <span className={`tabular whitespace-nowrap font-display font-bold leading-none ${big ? "text-[64px]" : "text-2xl"}`}>
      {value}
      <span className={small}>{unit}</span>
    </span>
  );
}

export function GoalRow({ goal, today }: { goal: GoalView; today: string }) {
  const t = useTranslations("goals");
  const te = useTranslations("enums");
  const locale = useIntlLocale();
  const Icon = GOAL_ICONS[goal.kind];
  const measured = goal.status === "running" && goal.kind !== "free";

  return (
    <Link href={`/jouer/objectifs/${goal.id}`} className="flex flex-col gap-2.5 py-3.5 hover:bg-accent">
      <span className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug">{goalName(goal, today, locale, t)}</span>
        {measured && <Reading goal={goal} />}
      </span>
      {measured && <GoalFrets percent={goal.percent} label={t("progress", { percent: goal.percent })} />}
      <span className="flex justify-between gap-3 text-[13px] text-muted-foreground">
        {goal.status === "reached" && <span className="font-semibold text-success">{t("reachedOn", { date: goalDate(parisDay(goal.reached_at!), locale, true) })}</span>}
        {goal.status === "ended" && (
          <>
            <span>{goal.kind === "free" ? t("endedFree") : t("endedAt", { percent: goal.percent })}</span>
            <span>{goalDate(goal.end_date, locale)}</span>
          </>
        )}
        {goal.status === "upcoming" && <span>{t("startsOn", { date: goalDate(goal.start_date, locale, true) })}</span>}
        {goal.status === "running" && (
          <>
            <span>
              {t("daysLeft", { count: dayNumber(goal.end_date) - dayNumber(today) })}
              {goal.instrument && ` · ${instrumentLabel({ instrument: goal.instrument, custom_label: null }, te)}`}
            </span>
            {goal.kind === "free" ? <span>{t("byHand")}</span> : goal.pace && <span className={goal.pace === "ahead" ? "font-semibold text-success" : ""}>{t(goal.pace)}</span>}
          </>
        )}
      </span>
    </Link>
  );
}

export function GoalDetail({ goal, shared, isPaid, today }: { goal: GoalView; shared: boolean; isPaid: boolean; today: string }) {
  const t = useTranslations("goals");
  const te = useTranslations("enums");
  const locale = useIntlLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (action: () => Promise<{ success: boolean; error?: string }>, then?: string) =>
    startTransition(async () => {
      setError(null);
      const result = await action();
      if (!result.success) setError(result.error ?? t("form.failed"));
      else if (then) router.replace(then);
      else router.refresh();
    });

  const { status, kind } = goal;
  const open = status === "running" || status === "upcoming";
  const single = kind === "free" || kind === "song";
  const missing = Math.max(0, goal.target_value - goal.current);
  const days = dayNumber(goal.end_date) - dayNumber(today);
  const noTempo = isTempoKind(kind) && goal.current === 0;
  const itemGone = (needsSong(kind) && !goal.song_id) || (kind === "exercise_tempo" && !goal.exercise_id);
  const playHref = goal.song_id ? `/jouer?song=${goal.song_id}` : goal.exercise_id ? `/jouer?exercise=${goal.exercise_id}` : "/jouer";

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Link href="/jouer/objectifs" className={backLink}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t("title")}
        </Link>
        <p className={eyebrow}>
          {t(`kind.${kind}`)}
          {goal.instrument && ` · ${instrumentLabel({ instrument: goal.instrument, custom_label: null }, te)}`}
        </p>
        <h1 className="break-words font-display text-4xl font-bold uppercase leading-none">{goalName(goal, today, locale, t)}</h1>
        <p className="text-sm text-muted-foreground">
          {t("range", { start: goalDate(goal.start_date, locale, true), end: goalDate(goal.end_date, locale, true) })}
        </p>
      </div>

      {kind !== "free" && status !== "upcoming" && !itemGone && !(kind === "song" && status === "reached") && (
        <div className="flex flex-col gap-3">
          <Reading goal={goal} big />
          <GoalFrets percent={goal.percent} label={t("progress", { percent: goal.percent })} />
        </div>
      )}

      {status === "reached" && <p className="font-semibold text-success">{t("reachedOn", { date: goalDate(parisDay(goal.reached_at!), locale, true) })}</p>}
      {status === "ended" && (
        <p>
          {kind === "free" ? t("endedFree") : t("endedAt", { percent: goal.percent })}
          {!single && !noTempo && `. ${t("detail.missing", { amount: goalAmount(kind, missing, t) })}`}
        </p>
      )}
      {status === "upcoming" && <p>{t("detail.willStart", { date: goalDate(goal.start_date, locale, true) })}</p>}
      {kind === "free" && open && <p className="text-sm text-muted-foreground">{t("detail.freeHint")}</p>}
      {itemGone && <p className="text-sm text-muted-foreground">{t("detail.itemGone")}</p>}

      {status === "running" && !single && (
        <div className="grid grid-cols-2 border-y border-border">
          <div className="flex flex-col gap-1 py-3.5 pr-4">
            {!noTempo && <span className="tabular font-display text-[28px] font-bold leading-none">{goalAmount(kind, missing, t)}</span>}
            <span className="text-[13px] text-muted-foreground">{t(noTempo ? "detail.noTempo" : isTempoKind(kind) || kind === "bpm" ? "detail.toGain" : "detail.left", { time: t("daysLeft", { count: days }) })}</span>
          </div>
          <div className="flex flex-col gap-1 border-l border-border py-3.5 pl-4">
            {goal.pace ? (
              <>
                <span className={`font-display text-[28px] font-bold leading-none ${goal.pace === "ahead" ? "text-success" : ""}`}>{t(goal.pace)}</span>
                <span className="text-[13px] text-muted-foreground">{t("detail.pace")}</span>
              </>
            ) : isPaid ? (
              <span className="text-[13px] text-muted-foreground">{t("detail.paceUnknown")}</span>
            ) : (
              <Link href={pricingHref("goals")} className="flex flex-col items-start gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
                <span className="rounded bg-foreground px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-background">{t("pro.tag")}</span>
                {t("detail.pacePro")}
              </Link>
            )}
          </div>
        </div>
      )}
      {status === "running" && kind === "minutes" && (
        <p className="text-sm text-muted-foreground">
          {t("detail.perDay", { duration: goalDuration(Math.ceil(missing / (days + 1)), t), date: goalDate(goal.end_date, locale) })}
        </p>
      )}
      {open && kind === "tempo" && <p className="text-sm text-muted-foreground">{t("detail.onSong")}</p>}

      <div className="flex flex-col gap-2.5">
        {status === "reached" && (
          <div className="flex flex-col gap-1.5">
            <button type="button" disabled={pending} onClick={() => run(() => setGoalShared(goal.id, !shared))} className={shared ? secondaryButton : primaryButton}>
              <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
              {t(shared ? "unshare" : "share")}
            </button>
            {!shared && <span className="text-center text-xs text-muted-foreground">{t("shareHint")}</span>}
          </div>
        )}
        {/* Fait a temps mais pas coche : on peut encore le dire apres la fin. */}
        {(open || status === "ended") && kind === "free" && (
          <button type="button" disabled={pending} onClick={() => run(() => setFreeGoalDone(goal.id, true))} className={primaryButton}>
            <Check className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            {t("detail.done")}
          </button>
        )}
        {status === "running" && kind !== "free" && (
          <Link href={playHref} className={primaryButton}>
            <Play className="h-4 w-4 fill-current" strokeWidth={0} aria-hidden="true" />
            {t("detail.play")}
          </Link>
        )}
        {status === "ended" && !itemGone && (
          <button type="button" disabled={pending} onClick={() => run(() => extendGoal(goal.id))} className={kind === "free" ? secondaryButton : primaryButton}>
            {t("detail.extend")}
          </button>
        )}
        {(status === "ended" || (status === "reached" && kind !== "song")) && !itemGone && (
          <Link href={`/jouer/objectifs/nouveau?depuis=${goal.id}`} className={secondaryButton}>
            {t("detail.again")}
          </Link>
        )}
        {status === "reached" && kind === "free" && (
          <button type="button" disabled={pending} onClick={() => run(() => setFreeGoalDone(goal.id, false))} className={secondaryButton}>
            {t("detail.undo")}
          </button>
        )}
        {open && (isPaid || !isTempoKind(kind)) && (
          <Link href={`/jouer/objectifs/${goal.id}/modifier`} className={secondaryButton}>
            {t("edit")}
          </Link>
        )}
        {confirming ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setConfirming(false)} className={secondaryButton}>
              {t("detail.cancel")}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => deleteGoal(goal.id), "/jouer/objectifs")}
              className="min-h-[48px] rounded-xl border border-destructive px-4 font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-50"
            >
              {t("detail.confirm")}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="min-h-[48px] rounded-xl px-4 font-semibold text-destructive hover:bg-destructive/10">
            {t("detail.delete")}
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
