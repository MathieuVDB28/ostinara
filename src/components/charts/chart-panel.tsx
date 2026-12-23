"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { getChart, saveChart, saveChartSettings } from "@/lib/actions/charts";
import { chartChords } from "@/lib/chart";
import type { Chart, ChartTarget } from "@/types";
import { ChartEditor } from "./chart-editor";
import { ChartView } from "./chart-view";

const PILL =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-semibold transition-colors hover:bg-accent disabled:opacity-50";

interface ChartPanelProps {
  target: ChartTarget;
  readOnly?: boolean;
}

/** Ce qui est tape sans etre enregistre survit a une fenetre fermee par megarde. */
function draftStore(key: string) {
  return {
    read: () => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    write: (value: string | null) => {
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
      } catch {
        // Stockage bloque : pas de brouillon.
      }
    },
  };
}

/** Paroles et accords d'un morceau : lire, transposer, ecrire. A remonter par `key`. */
export function ChartPanel({ target, readOnly = false }: ChartPanelProps) {
  const t = useTranslations("charts");
  const personal = "songId" in target;
  const id = personal ? target.songId : target.bandSongId;
  const draft = draftStore(`ostinara_chart_draft:${id}`);

  const [chart, setChart] = useState<Chart | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [text, setText] = useState<string | null>(null);
  const [recovered, setRecovered] = useState(false);
  const [transpose, setTranspose] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await getChart(personal ? { songId: id } : { bandSongId: id }).catch(() => null);
      if (cancelled) return;
      if (!loaded) return setState("failed");
      setChart(loaded);
      setTranspose(loaded.transpose);
      const pending = readOnly ? null : draftStore(`ostinara_chart_draft:${id}`).read();
      if (pending?.trim() && pending !== loaded.content) {
        setText(pending);
        setRecovered(true);
      }
      setState("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [id, personal, readOnly]);

  const edit = (value: string) => {
    setText(value);
    draft.write(value);
  };

  const stop = () => {
    draft.write(null);
    setText(null);
    setRecovered(false);
    setError(null);
  };

  const save = async () => {
    if (text === null || !chart) return;
    setSaving(true);
    setError(null);
    try {
      const result = await saveChart(target, text, chart.updatedAt);
      if (result.success) {
        setChart(result.chart);
        stop();
      } else setError(result.error);
    } catch {
      setError(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const shift = (step: number) => {
    // Onze demi-tons au plus : au douzieme, on est revenu au depart.
    const next = (transpose + step) % 12;
    setTranspose(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void saveChartSettings(target, { transpose: next }).catch(() => {}), 600);
  };

  if (state === "loading") return <p className="py-2 text-sm text-muted-foreground">{t("loading")}</p>;
  if (state === "failed" || !chart) return <p className="py-2 text-sm text-destructive">{t("loadFailed")}</p>;

  if (text !== null) {
    return (
      <div className="space-y-3">
        {recovered && <p className="text-sm text-muted-foreground">{t("recovered")}</p>}
        <ChartEditor value={text} onChange={edit} onSave={save} onCancel={stop} saving={saving} />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (!chart.content) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{personal ? t("empty") : t("emptyBand")}</p>
        {!readOnly && (
          <button type="button" onClick={() => setText("")} className={PILL}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {t("start")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {chartChords(chart.content).length > 0 && (
          <div role="group" aria-label={t("transpose")} className="flex items-center gap-1">
            <button type="button" aria-label={t("down")} onClick={() => shift(-1)} className={`${PILL} w-11 px-0`}>
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => transpose !== 0 && shift(-transpose)}
              title={transpose !== 0 ? t("reset") : undefined}
              className="tabular min-h-[44px] min-w-20 text-center text-xs font-semibold text-muted-foreground"
            >
              <span aria-live="polite">{transpose === 0 ? t("original") : t("shifted", { count: Math.abs(transpose), steps: transpose > 0 ? `+${transpose}` : String(transpose) })}</span>
            </button>
            <button type="button" aria-label={t("up")} onClick={() => shift(1)} className={`${PILL} w-11 px-0`}>
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
        {!readOnly && (
          <button type="button" onClick={() => setText(chart.content)} className={`${PILL} ml-auto`}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            {t("edit")}
          </button>
        )}
      </div>
      <ChartView content={chart.content} transpose={transpose} />
      {chart.updatedBy && <p className="text-xs text-muted-foreground">{t("updatedBy", { name: chart.updatedBy })}</p>}
    </div>
  );
}
