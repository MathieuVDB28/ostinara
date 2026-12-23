"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Play } from "lucide-react";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import { instrumentLabel } from "@/lib/instruments";
import { leavePath, moveToNextPath, startPath } from "@/lib/actions/paths";
import { PATHS_BY_ID, SESSIONS_PER_WEEK, pathLength, pathNeighbour, pathSession, sessionMinutes, type PathDef } from "@/lib/paths/catalog";
import type { PathProgress } from "@/lib/paths/server";
import type { Instrument } from "@/types";

/*
 * Les parcours guides (lib/paths) : la liste, et la page d'un parcours avec
 * sa seance du jour et ses semaines. Style Atelier (chiffres condenses,
 * filets, frettes).
 */

type PathsT = ReturnType<typeof useTranslations<"paths">>;

function pathName(id: string, t: PathsT) {
  return t(`catalog.${id}.name` as Parameters<PathsT>[0]);
}

function ProgressFrets({ done, total }: { done: number; total: number }) {
  const filled = Math.round((done / total) * 12);
  return (
    <span className="grid grid-cols-12 gap-[3px]" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className={`h-2.5 rounded-[2px] ${i < filled ? "bg-primary" : "bg-muted"}`} />
      ))}
    </span>
  );
}

function useStart() {
  const router = useRouter();
  const t = useTranslations("paths");
  const [pending, startTransition] = useTransition();
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => ReturnType<typeof startPath>, then?: string) =>
    startTransition(async () => {
      setError(null);
      const result = await action();
      if (result.locked) setLocked(true);
      else if (!result.success) setError(result.error ?? t("failed"));
      else if (then) router.push(then);
      else router.refresh();
    });
  const start = (id: string, then?: string) => run(() => startPath(id), then);
  const moveOn = (id: string, then: string) => run(() => moveToNextPath(id), then);
  return { start, moveOn, pending, locked, error };
}

function Meta({ path }: { path: PathDef }) {
  const t = useTranslations("paths");
  const minutes = sessionMinutes(path.weeks[0].items);
  return (
    <span className="text-xs text-muted-foreground">
      {t("meta", { weeks: path.weeks.length, minutes, sessions: pathLength(path) })}
    </span>
  );
}

/** « A faire apres : … » : le niveau d'avant, conseille mais pas impose. */
function PreviousHint({ path, progress }: { path: PathDef; progress: PathProgress[] }) {
  const t = useTranslations("paths");
  const previous = pathNeighbour(path, -1);
  if (!previous || progress.some((p) => p.pathId === previous.id && p.finished)) return null;
  return <span className="text-xs text-muted-foreground">{t("after", { name: pathName(previous.id, t) })}</span>;
}

export function PathsList({
  progress,
  primaryInstrument,
}: {
  progress: PathProgress[];
  primaryInstrument: Instrument;
}) {
  const t = useTranslations("paths");
  const te = useTranslations("enums");
  const tn = useTranslations("nav");
  const { start, pending, locked, error } = useStart();
  const byId = new Map(progress.map((p) => [p.pathId, p]));
  const all = Object.values(PATHS_BY_ID).filter((p): p is PathDef => Boolean(p)).sort((a, b) => a.level - b.level);
  const mine = all.filter((p) => byId.has(p.id));
  const forYou = all.filter((p) => !byId.has(p.id) && (p.instrument === primaryInstrument || p.instrument === null));
  const others = all.filter((p) => !byId.has(p.id) && !forYou.includes(p));

  const card = (path: PathDef) => {
    const state = byId.get(path.id);
    return (
      <li key={path.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
            {path.instrument ? instrumentLabel({ instrument: path.instrument, custom_label: null }, te) : t("forAll")} · {t("level", { level: path.level })}
          </span>
          <Link href={`/jouer/parcours/${path.id}`} className="font-display text-2xl font-bold uppercase leading-tight hover:underline">
            {pathName(path.id, t)}
          </Link>
          <p className="text-sm text-secondary-foreground">{t(`catalog.${path.id}.tagline` as Parameters<PathsT>[0])}</p>
          <Meta path={path} />
          {!state && <PreviousHint path={path} progress={progress} />}
        </div>
        {state ? (
          <>
            <ProgressFrets done={state.done} total={state.total} />
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold">
                {state.finished ? t("finished") : t("progress", { done: state.done, total: state.total })}
              </span>
              <Link
                href={`/jouer/parcours/${path.id}`}
                className="min-h-[44px] rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90"
              >
                {t("open")}
              </Link>
            </div>
          </>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => start(path.id, `/jouer/parcours/${path.id}`)}
              className="min-h-[44px] rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {t("start")}
            </button>
            <Link
              href={`/jouer/parcours/${path.id}`}
              className="flex min-h-[44px] items-center rounded-full border border-border px-4 text-sm font-semibold hover:bg-accent"
            >
              {t("open")}
            </Link>
          </div>
        )}
      </li>
    );
  };

  const section = (title: string, paths: PathDef[]) =>
    paths.length > 0 && (
      <section className="flex flex-col gap-3">
        <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{title}</h2>
        <ul className="grid gap-3 md:grid-cols-2">{paths.map(card)}</ul>
      </section>
    );

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <Link href="/jouer" className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {tn("play")}
      </Link>
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-bold uppercase">{t("title")}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("lead")}</p>
      </header>
      {locked && <ProUpsell source="paths" feature={t("locked.feature")} description={t("locked.description")} />}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {section(t("mine"), mine)}
      {section(t("forYou"), forYou)}
      {section(t("others"), others)}
    </div>
  );
}

export function PathDetail({
  pathId,
  progress,
  others,
  exerciseNames,
  isPaid,
}: {
  pathId: string;
  progress: PathProgress | null;
  /** Mes autres parcours commences. */
  others: PathProgress[];
  /** Nom (traduit) de chaque exercice, par cle. */
  exerciseNames: Record<string, string>;
  isPaid: boolean;
}) {
  const t = useTranslations("paths");
  const te = useTranslations("enums");
  const router = useRouter();
  const { start, moveOn, pending, locked, error } = useStart();
  const [leaving, startLeaving] = useTransition();
  const path = PATHS_BY_ID[pathId]!;
  const total = pathLength(path);
  const day = progress?.nextDay ?? null;
  const today = day ? pathSession(path, day) : null;

  // Termine : le niveau suivant, s'il n'est pas deja commence.
  const next = progress?.finished ? pathNeighbour(path, 1) : null;
  const offerNext = next && !others.some((p) => p.pathId === next.id) ? next : null;

  const goNext = (to: PathDef) => {
    if (!isPaid && !window.confirm(t("nextConfirm", { name: pathName(to.id, t) }))) return;
    moveOn(pathId, `/jouer/parcours/${to.id}`);
  };

  const leave = () => {
    if (!window.confirm(t("leaveConfirm"))) return;
    startLeaving(async () => {
      await leavePath(pathId);
      router.push("/jouer/parcours");
    });
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Link href="/jouer/parcours" className="flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <header className="flex flex-col gap-1.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
          {path.instrument ? instrumentLabel({ instrument: path.instrument, custom_label: null }, te) : t("forAll")} · {t("level", { level: path.level })}
        </span>
        <h1 className="font-display text-4xl font-bold uppercase leading-none">{pathName(pathId, t)}</h1>
        <p className="text-sm text-secondary-foreground">{t(`catalog.${pathId}.tagline` as Parameters<PathsT>[0])}</p>
        <Meta path={path} />
        {!progress && <PreviousHint path={path} progress={others} />}
      </header>

      {locked && <ProUpsell source="paths" feature={t("locked.feature")} description={t("locked.description")} />}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {progress ? (
        <section className="flex flex-col gap-3 rounded-[20px] bg-foreground p-5 text-background">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-80">
              {progress.finished ? t("finished") : t("today", { day: day ?? total, total })}
            </span>
            <span className="text-xs opacity-80">{t("progress", { done: progress.done, total })}</span>
          </div>
          <span className="grid grid-cols-12 gap-[3px]" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className={`h-2.5 rounded-[2px] ${i < Math.round((progress.done / total) * 12) ? "bg-background" : "bg-background/25"}`} />
            ))}
          </span>
          {today && !progress.todayDone && (
            <>
              <ul className="flex flex-col gap-1.5 text-sm">
                {today.items.map((item) => (
                  <li key={item.key} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">
                      {exerciseNames[item.key] ?? item.key} · {item.bpm} BPM
                    </span>
                    <span className="tabular shrink-0 font-display text-[17px] font-bold">{item.minutes} min</span>
                  </li>
                ))}
              </ul>
              {today.note && <p className="text-xs opacity-80">{t(`catalog.${pathId}.note` as Parameters<PathsT>[0])}</p>}
              {today.final && <p className="text-xs opacity-80">{t("finalHint")}</p>}
              <Link
                href={`/jouer?parcours=${pathId}`}
                className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-background text-base font-bold text-foreground hover:opacity-90"
              >
                <Play className="h-[18px] w-[18px] fill-current" aria-hidden="true" />
                {t("launch", { day: day! })}
              </Link>
            </>
          )}
          {progress.todayDone && !progress.finished && <p className="text-sm">{t("todayDone")}</p>}
          {offerNext ? (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={() => goNext(offerNext)}
                className="min-h-[52px] rounded-full bg-background px-5 py-2.5 text-base font-bold text-foreground hover:opacity-90 disabled:opacity-50"
              >
                {isPaid
                  ? t("next", { level: offerNext.level, name: pathName(offerNext.id, t) })
                  : t("leaveNext", { level: offerNext.level })}
              </button>
              {!isPaid && <p className="text-xs opacity-80">{t("leaveNextHint")}</p>}
            </>
          ) : (
            <p className="text-xs opacity-70">{t("validateHint")}</p>
          )}
        </section>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => start(pathId)}
          className="flex h-[52px] items-center justify-center rounded-full bg-primary text-base font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {t("start")}
        </button>
      )}

      <ol className="flex flex-col gap-3">
        {path.weeks.map((week, index) => {
          const first = index * SESSIONS_PER_WEEK + 1;
          const current = day !== null && day >= first && day < first + SESSIONS_PER_WEEK;
          return (
            <li key={index} className={`rounded-2xl border bg-card p-4 ${current ? "border-primary" : "border-border"}`}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-semibold">
                  {t("week", { number: index + 1 })} · {t(`catalog.${pathId}.weeks.${index}` as Parameters<PathsT>[0])}
                </h2>
                <span className="text-xs text-muted-foreground">{sessionMinutes(week.items)} min</span>
              </div>
              <ul className="mt-2 flex flex-col gap-1 text-sm text-secondary-foreground">
                {week.items.map((item) => (
                  <li key={item.key} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{exerciseNames[item.key] ?? item.key}</span>
                    <span className="tabular shrink-0 text-muted-foreground">{item.bpm} BPM · {item.minutes} min</span>
                  </li>
                ))}
              </ul>
              {week.note && <p className="mt-2 text-xs text-muted-foreground">{t(`catalog.${pathId}.note` as Parameters<PathsT>[0])}</p>}
            </li>
          );
        })}
        <li className={`rounded-2xl border bg-card p-4 ${today?.final ? "border-primary" : "border-border"}`}>
          <h2 className="font-semibold">{t("final")}</h2>
          <p className="mt-1 text-sm text-secondary-foreground">{t("finalHint")}</p>
        </li>
      </ol>

      {progress && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => start(pathId)}
            className="min-h-[44px] rounded-full border border-border px-4 text-sm font-semibold hover:bg-accent disabled:opacity-50"
          >
            {t("restart")}
          </button>
          <button
            type="button"
            disabled={leaving}
            onClick={leave}
            className="min-h-[44px] rounded-full px-4 text-sm font-semibold text-muted-foreground hover:text-destructive disabled:opacity-50"
          >
            {t("leave")}
          </button>
        </div>
      )}
    </div>
  );
}
