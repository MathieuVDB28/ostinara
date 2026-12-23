"use client";

import { useRef, useState, type ClipboardEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { CHART_MAX, chartChords, convertChordsAbove, transposeChart } from "@/lib/chart";
import { ChartView } from "./chart-view";

const PILL =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-semibold transition-colors hover:bg-accent disabled:opacity-50";

interface ChartEditorProps {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
}

/** Ecrire une feuille : le texte, l'apercu, et le collage converti. */
export function ChartEditor({ value, onChange, onSave, onCancel, saving }: ChartEditorProps) {
  const t = useTranslations("charts");
  const [preview, setPreview] = useState(false);
  /** Le texte tel qu'il aurait ete colle, pour revenir en arriere. */
  const [rawPaste, setRawPaste] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  const change = (next: string) => {
    setRawPaste(null);
    onChange(next);
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    const converted = convertChordsAbove(pasted);
    // Rien a convertir : le collage normal, avec l'annulation du navigateur.
    if (converted === pasted || !pasted.includes("\n")) return;
    event.preventDefault();
    const { selectionStart: start, selectionEnd: end } = event.currentTarget;
    const put = (text: string) => value.slice(0, start) + text + value.slice(end);
    onChange(put(converted));
    setRawPaste(put(pasted));
  };

  /** Un accord a l'endroit du curseur : les crochets sont penibles sur telephone. */
  const insert = (chord: string) => {
    const area = ref.current;
    const at = area?.selectionStart ?? value.length;
    const end = area?.selectionEnd ?? at;
    const text = chord ? `[${chord}]` : "[]";
    change(value.slice(0, at) + text + value.slice(end));
    const caret = chord ? at + text.length : at + 1;
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(caret, caret);
    });
  };

  const tooLong = value.length > CHART_MAX;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("mode")} className="flex gap-0.5 rounded-xl border border-border bg-card p-[3px]">
          {([false, true] as const).map((mode) => (
            <button
              key={String(mode)}
              type="button"
              aria-pressed={preview === mode}
              onClick={() => setPreview(mode)}
              className={`min-h-[36px] rounded-[9px] px-3 text-sm font-semibold ${
                preview === mode ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {mode ? t("preview") : t("write")}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <span className="text-xs text-muted-foreground">{t("transposeText")}</span>
          <button type="button" aria-label={t("down")} onClick={() => change(transposeChart(value, -1))} className={`${PILL} w-11 px-0`}>
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" aria-label={t("up")} onClick={() => change(transposeChart(value, 1))} className={`${PILL} w-11 px-0`}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {preview ? (
        <div className="min-h-40 rounded-xl border border-border bg-card p-4">
          {value.trim() ? <ChartView content={value} /> : <p className="text-sm text-muted-foreground">{t("nothingYet")}</p>}
        </div>
      ) : (
        <>
          <textarea
            ref={ref}
            value={value}
            onChange={(event) => change(event.target.value)}
            onPaste={onPaste}
            rows={14}
            spellCheck={false}
            autoCapitalize="sentences"
            aria-label={t("title")}
            placeholder={t("placeholder")}
            className="w-full rounded-xl border border-input bg-background px-3 py-2.5 text-base leading-relaxed focus:border-primary"
          />
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => insert("")} className={PILL}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("chord")}
            </button>
            {chartChords(value)
              .slice(0, 12)
              .map((chord) => (
                <button key={chord} type="button" onClick={() => insert(chord)} className={PILL} aria-label={t("insertChord", { chord })}>
                  {chord}
                </button>
              ))}
          </div>
        </>
      )}

      {rawPaste !== null && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("converted")}{" "}
          <button type="button" onClick={() => change(rawPaste)} className="font-semibold text-foreground underline underline-offset-2">
            {t("undoConvert")}
          </button>
        </p>
      )}
      <p className={`text-xs ${tooLong ? "text-destructive" : "text-muted-foreground"}`}>
        {tooLong ? t("tooLong", { max: CHART_MAX }) : t("help")}
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={saving || tooLong}
          onClick={onSave}
          className="min-h-[44px] rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {saving ? t("saving") : t("save")}
        </button>
        <button type="button" disabled={saving} onClick={onCancel} className={PILL}>
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}
