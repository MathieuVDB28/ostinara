"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AArrowDown, AArrowUp, ChevronLeft, ChevronRight, CloudOff, List, Minus, Moon, Pause, Play, Plus, SlidersHorizontal, Sun, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { ChartView } from "@/components/charts/chart-view";
import { saveChartSettings } from "@/lib/actions/charts";
import { formatMusicalKey, partsFromSections } from "@/lib/band-songs";
import { chartChords } from "@/lib/chart";
import { useWakeLock } from "@/lib/hooks/use-wake-lock";
import { keepStageOffline, readPendingSettings, setPendingSettings, type StageSettings } from "@/lib/offline/stage";
import { clampSeconds, defaultScrollSeconds, formatClock, nudgeSeconds, type Stage, type StageSlide } from "@/lib/stage";
import type { ChartTarget } from "@/types";

const PREFS_KEY = "ostinara_stage_prefs";
const SIZES = [18, 21, 24, 28, 32, 38, 45, 54];
const ICON =
  "inline-flex h-12 min-w-12 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const PILL =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-semibold transition-colors hover:bg-accent";

const targetId = (target: ChartTarget) => ("songId" in target ? target.songId : target.bandSongId);

/** Les reglages faits sans reseau passent devant ceux de la page gardee. */
function withPending(slides: StageSlide[]): StageSlide[] {
  const pending = readPendingSettings();
  const apply = (sheet: StageSlide["band"]) => {
    const mine = sheet && pending[targetId(sheet.target)];
    return sheet && mine
      ? { ...sheet, transpose: mine.transpose ?? sheet.transpose, scrollSeconds: mine.scrollSeconds === undefined ? sheet.scrollSeconds : mine.scrollSeconds }
      : sheet;
  };
  return slides.map((slide) => ({
    ...slide,
    band: apply(slide.band),
    mine: apply(slide.mine),
    preferMine: (slide.band && pending[targetId(slide.band.target)]?.preferMine) ?? slide.preferMine,
  }));
}

/**
 * Le mode scene : une setlist, un morceau par ecran, en grand. Toucher le texte
 * lance ou arrete le defilement ; une pedale (Page suivante, fleches) avance
 * d'un ecran, puis passe au morceau suivant. L'ecran reste allume.
 */
export function StageView({ stage }: { stage: Stage }) {
  const t = useTranslations("stage");
  const tr = useTranslations("repertoire");
  const router = useRouter();
  const [slides, setSlides] = useState(stage.slides);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [panel, setPanel] = useState<"list" | "settings" | null>(null);
  const [size, setSize] = useState(3);
  const [dark, setDark] = useState(true);
  const [offlineReady, setOfflineReady] = useState<boolean | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useWakeLock(true);

  const slide = slides[index];
  const next = slides[index + 1] ?? null;
  const usesMine = Boolean(slide?.mine && (slide.preferMine || !slide.band));
  const sheet = slide ? (usesMine ? slide.mine : slide.band) : null;
  const seconds = slide && sheet ? (sheet.scrollSeconds ?? defaultScrollSeconds(slide, sheet.content)) : 0;

  const keep = useCallback(async () => {
    setOfflineReady(await keepStageOffline(stage.setlistId, stage.name));
  }, [stage.setlistId, stage.name]);

  /** Envoie les reglages en attente de cette setlist ; ceux qui echouent restent. */
  const flush = useCallback(async () => {
    const sheets = stage.slides.flatMap((entry) => [entry.band, entry.mine]);
    const targets = new Map(sheets.flatMap((entry) => (entry ? [[targetId(entry.target), entry.target] as const] : [])));
    let sent = false;
    for (const [id, settings] of Object.entries(readPendingSettings())) {
      const target = targets.get(id);
      const result = target ? await saveChartSettings(target, settings).catch(() => null) : null;
      // Rechange pendant l'envoi : la nouvelle valeur attend le prochain.
      if (result?.success && JSON.stringify(readPendingSettings()[id]) === JSON.stringify(settings)) {
        setPendingSettings(id, null);
        sent = true;
      }
    }
    return sent;
  }, [stage.slides]);

  // Au premier affichage : mes preferences, les reglages en attente, la copie hors ligne.
  useEffect(() => {
    try {
      const prefs = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "{}") as { size?: number; dark?: boolean };
      if (Number.isInteger(prefs.size) && prefs.size! >= 0 && prefs.size! < SIZES.length) setSize(prefs.size!);
      if (typeof prefs.dark === "boolean") setDark(prefs.dark);
    } catch {
      // Preferences par defaut.
    }
    setSlides((old) => withPending(old));

    void flush().then(keep);
  }, [flush, keep]);

  const savePrefs = (prefs: { size: number; dark: boolean }) => {
    setSize(prefs.size);
    setDark(prefs.dark);
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Stockage bloque : le reglage vaut pour cette fois.
    }
  };

  /** Garde le reglage ici d'abord : sur scene, le reseau n'est jamais sur. */
  const persist = (target: ChartTarget, settings: StageSettings) => {
    setPendingSettings(targetId(target), settings);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void flush().then((sent) => (sent ? keep() : undefined)), 1200);
  };

  const patchSheet = (settings: { transpose?: number; scrollSeconds?: number | null }) => {
    if (!sheet) return;
    const which = usesMine ? "mine" : "band";
    setSlides((old) => old.map((entry, i) => (i === index ? { ...entry, [which]: { ...sheet, ...settings } } : entry)));
    persist(sheet.target, settings);
  };

  const goTo = useCallback(
    (to: number) => {
      if (to < 0 || to >= slides.length) return;
      setPlaying(false);
      setPanel(null);
      setIndex(to);
      scroller.current?.scrollTo({ top: 0 });
    },
    [slides.length]
  );

  /** Un ecran de plus ; en bas de la feuille, le morceau suivant. */
  const page = useCallback(
    (step: 1 | -1) => {
      const box = scroller.current;
      if (!box) return;
      const left = step === 1 ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop;
      if (left > 8) box.scrollBy({ top: step * box.clientHeight * 0.85, behavior: "smooth" });
      else goTo(index + step);
    },
    [goTo, index]
  );

  const quit = useCallback(() => {
    // Sans reseau, la page de la setlist n'est peut-etre pas gardee : /offline prend le relais.
    if (navigator.onLine) router.push(`/setlists/${stage.setlistId}`);
    else window.location.assign(`/setlists/${stage.setlistId}`);
  }, [router, stage.setlistId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") {
        if (panel) setPanel(null);
        else quit();
      } else if (["ArrowRight", "ArrowDown", "PageDown"].includes(event.key)) page(1);
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) page(-1);
      else if (event.key === " " && !(event.target instanceof HTMLButtonElement)) setPlaying((old) => !old);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, panel, quit]);

  // Le defilement : toute la feuille en `seconds`. Un geste du doigt deplace le
  // texte, et le defilement repart de la.
  useEffect(() => {
    if (!playing) return;
    const box = scroller.current;
    if (!box) return;
    let position = box.scrollTop;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const distance = box.scrollHeight - box.clientHeight;
      if (Math.abs(box.scrollTop - position) > 2) position = box.scrollTop;
      // Un onglet revenu au premier plan ne saute pas d'un coup.
      position += (distance / seconds) * Math.min(0.1, (now - last) / 1000);
      last = now;
      box.scrollTop = position;
      if (position >= distance) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, seconds, index]);

  if (!slide) {
    return (
      <div className="dark flex h-dvh flex-col items-center justify-center gap-5 bg-background p-6 text-center text-foreground">
        <p>{t("empty")}</p>
        <button type="button" onClick={quit} className={PILL}>
          {t("quit")}
        </button>
      </div>
    );
  }

  const facts = [
    formatMusicalKey(slide.keyNote, slide.keyMode, tr),
    slide.bpm ? tr("bpm", { bpm: slide.bpm }) : null,
    slide.capo ? t("capo", { fret: slide.capo }) : null,
    slide.tuning,
  ].filter(Boolean);
  const parts = partsFromSections(slide.structure);

  return (
    <div className={`${dark ? "dark" : ""} flex h-dvh flex-col bg-background text-foreground`}>
      <header className="flex items-center gap-1 border-b border-border px-1 pt-[env(safe-area-inset-top)]">
        <button type="button" onClick={quit} aria-label={t("quit")} className={ICON}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 py-1.5">
          <h1 className="truncate font-display text-xl font-bold uppercase leading-tight">{slide.title}</h1>
          <p className="truncate text-xs text-muted-foreground">
            <span className="tabular">
              {index + 1}/{slides.length}
            </span>
            {facts.length > 0 && ` · ${facts.join(" · ")}`}
          </p>
        </div>
        <button type="button" onClick={() => setPanel(panel === "list" ? null : "list")} aria-expanded={panel === "list"} aria-label={t("list")} className={ICON}>
          <List className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setPanel(panel === "settings" ? null : "settings")}
          aria-expanded={panel === "settings"}
          aria-label={t("settings")}
          className={ICON}
        >
          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {panel === "list" && (
        <div className="max-h-[60dvh] overflow-y-auto border-b border-border bg-card p-3">
          <p className="px-2 pb-2 text-sm font-semibold">{stage.name}</p>
          <ol>
            {slides.map((entry, i) => (
              <li key={entry.id}>
                {entry.section && (
                  <p className="px-2 pt-3 font-display text-sm font-bold uppercase text-muted-foreground">{entry.section.name}</p>
                )}
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={i === index}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-2 text-left ${i === index ? "bg-accent font-semibold" : "hover:bg-accent"}`}
                >
                  <span className="tabular w-6 text-right text-sm text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                  {!entry.band && !entry.mine && <span className="text-xs text-muted-foreground">{t("noSheetShort")}</span>}
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {panel === "settings" && (
        <div className="flex max-h-[60dvh] flex-wrap items-center gap-x-6 gap-y-3 overflow-y-auto border-b border-border bg-card p-4">
          <div role="group" aria-label={t("size")} className="flex items-center gap-1">
            <button type="button" disabled={size === 0} onClick={() => savePrefs({ size: size - 1, dark })} aria-label={t("smaller")} className={ICON}>
              <AArrowDown className="h-5 w-5" aria-hidden="true" />
            </button>
            <button type="button" disabled={size === SIZES.length - 1} onClick={() => savePrefs({ size: size + 1, dark })} aria-label={t("bigger")} className={ICON}>
              <AArrowUp className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <button type="button" onClick={() => savePrefs({ size, dark: !dark })} className={PILL}>
            {dark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            {dark ? t("light") : t("dark")}
          </button>
          {sheet && chartChords(sheet.content).length > 0 && (
            <div role="group" aria-label={t("transpose")} className="flex items-center gap-1">
              <button type="button" onClick={() => patchSheet({ transpose: (sheet.transpose - 1) % 12 })} aria-label={t("down")} className={ICON}>
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <span aria-live="polite" className="tabular min-w-24 text-center text-sm">
                {sheet.transpose === 0 ? t("original") : t("shifted", { count: Math.abs(sheet.transpose), steps: sheet.transpose > 0 ? `+${sheet.transpose}` : String(sheet.transpose) })}
              </span>
              <button type="button" onClick={() => patchSheet({ transpose: (sheet.transpose + 1) % 12 })} aria-label={t("up")} className={ICON}>
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
          {slide.band && slide.mine && (
            <div role="group" aria-label={t("whichSheet")} className="flex gap-1.5">
              {([false, true] as const).map((mine) => (
                <button
                  key={String(mine)}
                  type="button"
                  aria-pressed={usesMine === mine}
                  onClick={() => {
                    setPlaying(false);
                    setSlides((old) => old.map((entry, i) => (i === index ? { ...entry, preferMine: mine } : entry)));
                    persist(slide.band!.target, { preferMine: mine });
                  }}
                  className={`${PILL} ${usesMine === mine ? "border-primary bg-accent" : ""}`}
                >
                  {mine ? t("mySheet") : t("bandSheet")}
                </button>
              ))}
            </div>
          )}
          <p className="w-full text-xs text-muted-foreground">
            {offlineReady ? t("offlineReady") : offlineReady === false ? t("offlineNotReady") : t("offlinePreparing")}
          </p>
        </div>
      )}

      {/* Toucher le texte lance ou arrete ; le bouton du bas fait la meme chose au clavier. */}
      <div
        ref={scroller}
        onClick={() => {
          if (panel) setPanel(null);
          else if (sheet) setPlaying((old) => !old);
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-8"
        style={{ fontSize: SIZES[size] }}
      >
        {slide.section && (
          <div className="mb-[0.8em] border-b border-border pb-[0.5em]">
            <p className="font-display font-bold uppercase text-muted-foreground">{slide.section.name}</p>
            {slide.section.notes && <p className="whitespace-pre-line text-[0.75em]">{slide.section.notes}</p>}
          </div>
        )}
        {(slide.notes || slide.myNote) && (
          <div className="mb-[1em] space-y-[0.3em] border-l-4 border-primary pl-[0.6em] text-[0.75em]">
            {slide.notes && <p className="whitespace-pre-line">{slide.notes}</p>}
            {slide.myNote && <p className="whitespace-pre-line">{slide.myNote}</p>}
          </div>
        )}
        {sheet ? (
          <>
            <ChartView content={sheet.content} transpose={sheet.transpose} />
            <div className="h-[30dvh]" aria-hidden="true" />
          </>
        ) : (
          <div className="space-y-[0.8em]">
            {parts.length > 0 && (
              <ol className="space-y-[0.2em]">
                {parts.map((part, i) => (
                  <li key={i} className="flex justify-between gap-4">
                    <span className="font-semibold">{part.name}</span>
                    <span className="tabular text-muted-foreground">{part.measures}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="text-sm text-muted-foreground">{t("noSheet")}</p>
          </div>
        )}
      </div>

      <footer className="flex items-center gap-1 border-t border-border px-1 pb-[env(safe-area-inset-bottom)]">
        <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)} aria-label={t("previous")} className={ICON}>
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
        {sheet && (
          <div className="flex items-center">
            <button type="button" onClick={() => patchSheet({ scrollSeconds: nudgeSeconds(seconds, false) })} aria-label={t("slower")} className={ICON}>
              <Minus className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying(!playing)}
              aria-label={playing ? t("pause") : t("play")}
              className="inline-flex h-12 items-center gap-1.5 rounded-full bg-primary px-4 font-bold text-primary-foreground"
            >
              {playing ? <Pause className="h-5 w-5 fill-current" aria-hidden="true" /> : <Play className="h-5 w-5 fill-current" aria-hidden="true" />}
              <span className="tabular text-sm">{formatClock(clampSeconds(seconds))}</span>
            </button>
            <button type="button" onClick={() => patchSheet({ scrollSeconds: nudgeSeconds(seconds, true) })} aria-label={t("faster")} className={ICON}>
              <Plus className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
        {offlineReady === false && <CloudOff className="h-4 w-4 shrink-0 text-muted-foreground" aria-label={t("offlineNotReady")} />}
        <button
          type="button"
          disabled={!next}
          onClick={() => goTo(index + 1)}
          className="ml-auto flex h-14 min-w-0 flex-1 items-center justify-end gap-1 rounded-full pl-2 text-right transition-colors hover:bg-accent disabled:opacity-50"
        >
          <span className="min-w-0">
            <span className="block text-[11px] text-muted-foreground">{next ? (next.section?.name ?? t("next")) : t("last")}</span>
            {next && <span className="block truncate text-sm font-semibold">{next.title}</span>}
          </span>
          <ChevronRight className="h-6 w-6 shrink-0" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
