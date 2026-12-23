"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { useMyInstruments } from "@/components/providers/instruments-provider";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import { InstrumentSwitch } from "@/components/instruments/instrument-switch";
import { Cover } from "@/components/ui/cover";
import { useIntlLocale } from "@/i18n/intl-locale";
import { createGoal, previewGoal, updateGoal, type GoalInput } from "@/lib/actions/goals";
import { goalAmount, goalDate, goalName, goalUnit, periodLabel } from "@/lib/goal-format";
import { GOAL_KINDS, hasInstrumentChoice, isSingleKind, isTempoKind, needsSong, periodOptions, suggestTarget } from "@/lib/goals";
import { dayNumber, shiftDay } from "@/lib/streak";
import { GOAL_ICONS, backLink, primaryButton } from "./goal-parts";
import type { Goal, GoalKind, GoalPeriodKind, Instrument } from "@/types";

export interface GoalFormItem {
  id: string;
  title: string;
  subtitle: string | null;
  coverUrl: string | null;
  best: number | null;
  target: number | null;
  mastered: boolean;
}

interface GoalFormProps {
  songs: GoalFormItem[];
  exercises: GoalFormItem[];
  isPaid: boolean;
  /** Free : deja 2 objectifs en cours ou a venir. */
  full: boolean;
  today: string;
  /** L'objectif a modifier, ou celui que l'on recommence. */
  from?: Goal | null;
  editing?: boolean;
  initialKind?: GoalKind;
  /** `?annee=2027`, depuis le bilan de l'annee. */
  initialYear?: string;
}

const PERIODS: GoalPeriodKind[] = ["month", "quarter", "year", "custom"];
/** Assez de lignes pour choisir ; au-dela, on cherche. */
const VISIBLE_ITEMS = 6;
const chip = (active: boolean) =>
  `min-h-[44px] rounded-full border bg-card px-3.5 text-sm font-semibold transition-colors ${active ? "border-primary ring-1 ring-primary" : "border-border hover:bg-accent"}`;

/** Creer un objectif, le modifier (cible et periode) ou en recommencer un. */
export function GoalForm({ songs, exercises, isPaid, full, today, from = null, editing = false, initialKind, initialYear }: GoalFormProps) {
  const t = useTranslations("goals");
  const locale = useIntlLocale();
  const router = useRouter();
  const { instruments, primary, isMulti } = useMyInstruments();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [kind, setKind] = useState<GoalKind>(from?.kind ?? initialKind ?? "minutes");
  const [itemId, setItemId] = useState<string | null>(from?.song_id ?? from?.exercise_id ?? null);
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState(from?.title ?? "");
  const [instrument, setInstrument] = useState<Instrument | null>(from?.instrument ?? null);

  // La periode : une proposee (rang dans la liste), ou deux dates.
  const yearIndex = periodOptions("year", today).findIndex((p) => p.start.startsWith(`${initialYear}-`));
  const [periodKind, setPeriodKind] = useState<GoalPeriodKind>(() =>
    editing && from ? (matchPeriod(from, today) >= 0 ? from.period_kind : "custom") : yearIndex >= 0 ? "year" : from?.period_kind ?? "month"
  );
  const [periodIndex, setPeriodIndex] = useState(() =>
    editing && from ? Math.max(0, matchPeriod(from, today)) : yearIndex >= 0 ? yearIndex : defaultIndex(from?.period_kind ?? "month", today)
  );
  const [start, setStart] = useState(editing && from ? from.start_date : today);
  const [end, setEnd] = useState(editing && from ? from.end_date : shiftDay(today, 30));
  const period =
    periodKind === "custom" ? { kind: periodKind, start, end } : { ...periodOptions(periodKind, today)[periodIndex] };

  // La cible telle que saisie (heures pour le temps) ; null : celle que l'on propose.
  const [typed, setTyped] = useState<string | null>(from && !isSingleKind(from.kind) ? shown(from.kind, from.target_value) : null);

  const items = kind === "exercise_tempo" ? exercises : songs;
  const usesItem = needsSong(kind) || kind === "exercise_tempo";
  const item = usesItem ? items.find((i) => i.id === itemId) ?? null : null;
  const goalInstrument = needsSong(kind) ? instrument ?? primary : hasInstrumentChoice(kind) ? instrument : null;
  const locked = isTempoKind(kind) && !isPaid;

  // Ce que l'app compte deja, relu quand la mesure ou la periode change.
  const badDates = !start || !end || period.end < period.start || period.end < today;
  const previewKey = locked || badDates || (usesItem && !item) ? null : [kind, item?.id, goalInstrument, period.start, period.end].join("|");
  const [preview, setPreview] = useState<{ key: string; current: number; done: boolean } | null>(null);
  useEffect(() => {
    if (!previewKey) return;
    let stale = false;
    void previewGoal({
      kind,
      target: 1,
      instrument: goalInstrument,
      songId: needsSong(kind) ? itemId : null,
      exerciseId: kind === "exercise_tempo" ? itemId : null,
      periodKind,
      start: period.start,
      end: period.end,
    })
      .then((result) => !stale && setPreview({ key: previewKey, current: result?.current ?? 0, done: result?.done ?? false }))
      .catch(() => !stale && setPreview({ key: previewKey, current: 0, done: false }));
    return () => {
      stale = true;
    };
    // La cle resume tout ce que la lecture utilise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);
  const counted = preview && preview.key === previewKey ? preview : null;
  const current = counted?.current ?? 0;

  const suggested = isTempoKind(kind)
    ? item?.target && item.target > current
      ? item.target
      : Math.min(300, (current || 80) + 8)
    : suggestTarget(kind, period, current, today);
  const value = typed ?? shown(kind, suggested);
  const target = isSingleKind(kind) ? 1 : Math.round((Number(value) || 0) * (kind === "minutes" ? 60 : 1));

  const over = !isSingleKind(kind) && counted !== null && current >= target;
  const badTempo = isTempoKind(kind) && (target < 20 || target > 300);
  const ready =
    !locked && !badDates && !over && !badTempo && target >= 1 && (!usesItem || Boolean(item)) && !counted?.done && (kind !== "free" || title.trim().length > 0) && counted !== null;

  const chooseKind = (next: GoalKind) => {
    setKind(next);
    setTyped(null);
    setQuery("");
    setError(null);
    if ((next === "exercise_tempo") !== (kind === "exercise_tempo")) setItemId(null);
  };
  const choosePeriod = (next: GoalPeriodKind, index = defaultIndex(next, today)) => {
    setPeriodKind(next);
    setPeriodIndex(index);
    if (!editing && !isTempoKind(kind)) setTyped(null);
  };
  const step = (direction: 1 | -1) => {
    const now = Number(value) || 0;
    const size = kind === "minutes" && now >= 60 ? 5 : 1;
    setTyped(String(Math.max(1, Math.round((now + direction * size) * 100) / 100)));
  };

  const save = () =>
    startTransition(async () => {
      setError(null);
      const input: GoalInput = {
        kind,
        target,
        title,
        instrument: goalInstrument,
        songId: needsSong(kind) ? itemId : null,
        exerciseId: kind === "exercise_tempo" ? itemId : null,
        periodKind,
        start: period.start,
        end: period.end,
      };
      try {
        const result = editing && from ? await updateGoal(from.id, input) : await createGoal(input);
        if (!result.success) setError(result.error ?? t("form.failed"));
        else router.replace(editing && from ? `/jouer/objectifs/${from.id}` : "/jouer/objectifs");
      } catch {
        setError(t("form.failed"));
      }
    });

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase();
    const found = words ? items.filter((i) => `${i.title} ${i.subtitle ?? ""}`.toLowerCase().includes(words)) : items;
    const visible = found.slice(0, VISIBLE_ITEMS);
    const chosen = found.find((i) => i.id === itemId);
    return chosen && !visible.includes(chosen) ? [chosen, ...visible.slice(0, VISIBLE_ITEMS - 1)] : visible;
  }, [items, itemId, query]);

  const name = goalName(
    { kind, target_value: target, title: title.trim() || t("kind.free"), item_title: item?.title ?? null, period_kind: periodKind, start_date: period.start, end_date: period.end },
    today,
    locale,
    t
  );
  const weeks = badDates ? 1 : Math.max(1, (dayNumber(period.end) - Math.max(dayNumber(today), dayNumber(period.start)) + 1) / 7);
  const legend = "mb-2.5 text-base font-bold";

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href={editing && from ? `/jouer/objectifs/${from.id}` : "/jouer/objectifs"} className={backLink}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {editing ? t("detail.cancel") : t("title")}
        </Link>
        <h1 className="font-display text-4xl font-bold uppercase leading-none">{editing ? t("edit") : t("new")}</h1>
      </div>

      {full && !editing ? (
        <ProUpsell source="goals" feature={t("pro.limit")} description={t("pro.limitText")} />
      ) : (
        <>
          {!editing && (
            <fieldset>
              <legend className={legend}>{t("form.want")}</legend>
              <div role="radiogroup" aria-label={t("form.want")} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {GOAL_KINDS.map((entry) => {
                  const Icon = GOAL_ICONS[entry];
                  const active = entry === kind;
                  return (
                    <button
                      key={entry}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => chooseKind(entry)}
                      className={`flex min-h-[52px] items-center gap-2 rounded-xl border bg-card px-3 py-2 text-left text-sm font-semibold leading-tight transition-colors ${active ? "border-primary ring-1 ring-primary" : "border-border hover:bg-accent"}`}
                    >
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} strokeWidth={1.75} aria-hidden="true" />
                      <span className="min-w-0 flex-1">{t(`kind.${entry}`)}</span>
                      {isTempoKind(entry) && !isPaid && (
                        <span className="rounded bg-foreground px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-background">{t("pro.tag")}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {locked ? (
            <ProUpsell source="goal_tempo" feature={t("pro.tempo")} description={t("pro.tempoText")} />
          ) : (
            <>
              {usesItem && !editing && (
                <fieldset>
                  <legend className={legend}>{kind === "exercise_tempo" ? t("form.whichExercise") : t("form.whichSong")}</legend>
                  {items.length === 0 && <p className="text-sm text-muted-foreground">{t("form.noSong")}</p>}
                  {items.length > VISIBLE_ITEMS && (
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder={t("form.search")}
                      aria-label={t("form.search")}
                      className="mb-2 min-h-[44px] w-full rounded-xl border border-input bg-background px-3 text-base"
                    />
                  )}
                  <div role="radiogroup" className="flex flex-col">
                    {matches.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        role="radio"
                        aria-checked={entry.id === itemId}
                        onClick={() => {
                          setItemId(entry.id);
                          setTyped(null);
                        }}
                        className={`flex min-h-[60px] items-center gap-3 rounded-lg border px-2 py-2 text-left ${entry.id === itemId ? "border-primary ring-1 ring-primary" : "border-transparent border-b-border hover:bg-accent"}`}
                      >
                        {kind !== "exercise_tempo" && <Cover src={entry.coverUrl} className="h-11 w-11 rounded-[4px]" />}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{entry.title}</span>
                          <span className="block truncate text-[13px] text-muted-foreground">
                            {[entry.subtitle, kind === "song" && entry.mastered ? t("form.mastered") : entry.best ? t("form.best", { bpm: entry.best }) : null].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      </button>
                    ))}
                    {items.length > 0 && matches.length === 0 && <p className="text-sm text-muted-foreground">{t("form.noResult")}</p>}
                  </div>
                </fieldset>
              )}

              {kind === "free" && (
                <div>
                  <label htmlFor="goal-title" className={`block ${legend}`}>{t("form.what")}</label>
                  <input
                    id="goal-title"
                    value={title}
                    maxLength={80}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={t("form.placeholder")}
                    className="min-h-[48px] w-full rounded-xl border border-input bg-background px-3 text-base"
                  />
                  <p className="mt-2 text-sm text-muted-foreground">{t("form.freeHint")}</p>
                </div>
              )}

              {!isSingleKind(kind) && (!usesItem || item) && (
                <div>
                  <label htmlFor="goal-target" className={`block ${legend}`}>{t("form.target")}</label>
                  <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-2">
                    <button type="button" onClick={() => step(-1)} aria-label={t("form.less")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent">
                      <Minus className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <span className="flex min-w-0 items-baseline justify-center gap-2 text-muted-foreground">
                      <input
                        id="goal-target"
                        type="number"
                        inputMode={kind === "minutes" ? "decimal" : "numeric"}
                        min={1}
                        step={kind === "minutes" ? "any" : 1}
                        value={value}
                        onChange={(event) => setTyped(event.target.value)}
                        className="tabular w-28 bg-transparent text-right font-display text-[44px] font-bold leading-none text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      {goalUnit(kind, target, t)}
                    </span>
                    <button type="button" onClick={() => step(1)} aria-label={t("form.more")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent">
                      <Plus className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              <fieldset>
                <legend className={legend}>{t("form.period")}</legend>
                <div role="radiogroup" aria-label={t("form.period")} className="grid grid-cols-4 rounded-xl bg-muted p-1">
                  {PERIODS.map((entry) => (
                    <button
                      key={entry}
                      type="button"
                      role="radio"
                      aria-checked={entry === periodKind}
                      onClick={() => choosePeriod(entry)}
                      className={`min-h-[44px] rounded-lg text-[13px] font-semibold ${entry === periodKind ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {t(`form.${entry}`)}
                    </button>
                  ))}
                </div>
                {periodKind === "custom" ? (
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    {([["from", start, setStart], ["to", end, setEnd]] as const).map(([key, day, set]) => (
                      <label key={key} className="flex min-w-0 flex-col gap-1 text-[13px] text-muted-foreground">
                        {t(`form.${key}`)}
                        <input
                          type="date"
                          value={day}
                          min={key === "to" ? today : undefined}
                          onChange={(event) => set(event.target.value)}
                          className="min-h-[48px] w-full rounded-xl border border-input bg-background px-3 text-base text-foreground"
                        />
                      </label>
                    ))}
                  </div>
                ) : (
                  <div role="radiogroup" className="mt-3 flex flex-wrap gap-2">
                    {periodOptions(periodKind, today).map((option, index) => (
                      <button key={option.start} type="button" role="radio" aria-checked={index === periodIndex} onClick={() => choosePeriod(periodKind, index)} className={`${chip(index === periodIndex)} first-letter:uppercase`}>
                        {periodLabel(option, locale, t)}
                      </button>
                    ))}
                  </div>
                )}
              </fieldset>

              {isMulti && (hasInstrumentChoice(kind) || (needsSong(kind) && !editing)) && (
                <div>
                  <p className={legend}>{t("form.instrument")}</p>
                  <InstrumentSwitch
                    options={instruments}
                    value={goalInstrument}
                    onChange={setInstrument}
                    label={t("form.instrument")}
                    {...(hasInstrumentChoice(kind) ? { allLabel: t("form.all"), onAll: () => setInstrument(null) } : {})}
                  />
                </div>
              )}

              {(!usesItem || item) && (
                <div className="flex flex-col gap-1 border-y border-border py-4" aria-live="polite">
                  <p className="break-words font-bold">{name}</p>
                  <p className="text-sm text-muted-foreground">
                    {badDates
                      ? t("form.badDates")
                      : [
                          `${t("range", { start: goalDate(period.start, locale, true), end: goalDate(period.end, locale, true) })}.`,
                          !isSingleKind(kind) && !isTempoKind(kind) && current > 0 && t("form.counted", { amount: goalAmount(kind, current, t) }),
                          counted?.done
                            ? t("form.alreadyMastered")
                            : badTempo
                              ? t("form.badTempo")
                              : over
                                ? t("form.already")
                                : counted && isTempoKind(kind) && current > 0
                                  ? t("form.toGain", { bpm: target - current })
                                  : counted && (kind === "minutes" || kind === "sessions") && weeks > 1.5
                                    ? t("form.perWeek", { amount: goalAmount(kind, Math.ceil((target - current) / weeks), t) })
                                    : null,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                  </p>
                </div>
              )}

              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <button type="button" disabled={!ready || pending} onClick={save} className={primaryButton}>
                {editing ? t("form.saveEdit") : t("form.save")}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Une cible en base, telle qu'on la saisit : des heures pour le temps de jeu. */
function shown(kind: GoalKind, target: number): string {
  return String(kind === "minutes" ? Math.round((target / 60) * 100) / 100 : target);
}

/** La periode en cours, ou la suivante quand celle-ci est deja bien entamee. */
function defaultIndex(kind: GoalPeriodKind, today: string): number {
  if (kind === "custom") return 0;
  const [now] = periodOptions(kind, today);
  const length = dayNumber(now.end) - dayNumber(now.start) + 1;
  return (dayNumber(today) - dayNumber(now.start)) / length > 0.5 ? 1 : 0;
}

/** Le rang de la periode d'un objectif parmi celles proposees, -1 sinon. */
function matchPeriod(goal: Pick<Goal, "period_kind" | "start_date">, today: string): number {
  if (goal.period_kind === "custom") return -1;
  return periodOptions(goal.period_kind, today).findIndex((p) => p.start === goal.start_date);
}
