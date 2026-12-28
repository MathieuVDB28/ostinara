"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChartEditor } from "@/components/charts/chart-editor";
import { InstrumentSwitch } from "@/components/instruments/instrument-switch";
import { useMyInstruments } from "@/components/providers/instruments-provider";
import { Icon } from "@/components/ui/icon";
import { sameText, type OfflineChange } from "@/lib/offline/changes";
import type { RehearsalRsvpStatus, Song, SongStatus } from "@/types";
import { LABEL, PILL } from "./offline-kit";

/**
 * Modifier sans reseau : la modification est gardee sur l'appareil, l'ecran la
 * montre tout de suite. Rend faux si l'appareil n'a pas pu la garder.
 */
export type OfflineEdit = (change: OfflineChange, label: string) => Promise<boolean>;

const EditContext = createContext<OfflineEdit | null>(null);
export const OfflineEditProvider = EditContext.Provider;
/** `null` : une copie d'avant cette fonction, en lecture seule. */
export const useOfflineEdit = () => useContext(EditContext);

export const SAVE = "min-h-[44px] rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50";

export function EditError({ show }: { show: boolean }) {
  const t = useTranslations("offline.edit");
  return show ? <p role="alert" className="mt-2 text-sm text-destructive">{t("notKept")}</p> : null;
}

function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T | null; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => option.value !== value && onChange(option.value)}
          className={`${PILL} ${option.value === value ? "border-foreground bg-secondary" : "text-muted-foreground"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const STATUSES: SongStatus[] = ["want_to_learn", "learning", "mastered"];

/** Statut (par instrument) et tempo vise d'un morceau a moi. */
export function SongEdit({ song }: { song: Song }) {
  const t = useTranslations("offline.edit");
  const te = useTranslations("enums");
  const edit = useOfflineEdit()!;
  const { instruments, primary, isMulti } = useMyInstruments();
  const [instrument, setInstrument] = useState(primary);
  const [bpm, setBpm] = useState(song.target_bpm ? String(song.target_bpm) : "");
  const [failed, setFailed] = useState(false);
  const status = song.parts?.find((part) => part.instrument === instrument)?.status ?? "want_to_learn";
  const target = Number(bpm);
  const valid = Number.isInteger(target) && target >= 20 && target <= 300;

  return (
    <div className="space-y-4">
      <div>
        <p className={`${LABEL} mb-2`}>{t("status")}</p>
        {isMulti && (
          <div className="mb-2">
            <InstrumentSwitch options={instruments} value={instrument} onChange={setInstrument} label={t("instrument")} />
          </div>
        )}
        <Choices
          label={t("status")}
          value={status}
          options={STATUSES.map((value) => ({ value, label: te(`songStatus.${value}`) }))}
          onChange={async (value) => setFailed(!(await edit({ kind: "song_status", songId: song.id, instrument, status: value }, song.title)))}
        />
      </div>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (valid) setFailed(!(await edit({ kind: "song_target", songId: song.id, bpm: target }, song.title)));
        }}
      >
        <label htmlFor="offline-target" className={`${LABEL} mb-2 block`}>{t("target")}</label>
        <div className="flex items-center gap-2">
          <input id="offline-target" type="number" inputMode="numeric" min={20} max={300} value={bpm} onChange={(event) => setBpm(event.target.value)}
            className="tabular min-h-[44px] w-24 rounded-xl border border-input bg-card px-3 text-base" />
          <span className="text-sm text-muted-foreground">BPM</span>
          {valid && target !== song.target_bpm && <button type="submit" className={SAVE}>{t("save")}</button>}
        </div>
      </form>
      <EditError show={failed} />
    </div>
  );
}

/** Un texte a lire, et a modifier sur place. */
export function EditableText({ value, max, empty, onSave }: { value: string | null | undefined; max: number; empty: string; onSave: (text: string) => Promise<boolean> }) {
  const t = useTranslations("offline.edit");
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (draft === null) {
    return (
      <>
        {value ? <p className="whitespace-pre-wrap break-words text-[15px]">{value}</p> : <p className="text-sm text-muted-foreground">{empty}</p>}
        <EditButton label={value ? t("edit") : t("write")} onClick={() => setDraft(value ?? "")} />
      </>
    );
  }
  const save = async () => {
    const kept = sameText(draft, value) || (await onSave(draft.trim()));
    setFailed(!kept);
    if (kept) setDraft(null);
  };
  return (
    <>
      <textarea autoFocus aria-label={empty} value={draft} maxLength={max} rows={6} onChange={(event) => setDraft(event.target.value)}
        className="w-full rounded-xl border border-input bg-card p-3 text-base" />
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={save} className={SAVE}>{t("save")}</button>
        <button type="button" onClick={() => setDraft(null)} className={PILL}>{t("cancel")}</button>
      </div>
      <EditError show={failed} />
    </>
  );
}

function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`${PILL} mt-3`}>
      <Icon name="edit" className="h-4 w-4" />
      {label}
    </button>
  );
}

/** La cle du brouillon d'une feuille : la meme qu'en ligne (chart-panel), qui le reprendrait. */
const draftKey = (songId: string) => `ostinara_chart_draft:${songId}`;
const draftOf = (songId: string) => {
  try {
    return window.localStorage.getItem(draftKey(songId));
  } catch {
    return null;
  }
};
const keepDraft = (songId: string, text: string | null) => {
  try {
    if (text === null) window.localStorage.removeItem(draftKey(songId));
    else window.localStorage.setItem(draftKey(songId), text);
  } catch {
    // Stockage bloque : pas de brouillon.
  }
};

/** Ma feuille de paroles, a lire (`children`) ou a ecrire. */
export function ChartEdit({ song, content, children }: { song: Song; content: string; children: ReactNode }) {
  const t = useTranslations("offline.edit");
  const tc = useTranslations("charts");
  const edit = useOfflineEdit()!;
  const [text, setText] = useState<string | null>(() => {
    const draft = draftOf(song.id);
    return draft?.trim() && !sameText(draft, content) ? draft : null;
  });
  const [recovered, setRecovered] = useState(text !== null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const stop = () => {
    keepDraft(song.id, null);
    setText(null);
    setRecovered(false);
    setFailed(false);
  };
  if (text === null) {
    return (
      <>
        {children}
        <EditButton label={content ? t("edit") : tc("start")} onClick={() => setText(content)} />
      </>
    );
  }
  return (
    <div className="space-y-3">
      {recovered && <p className="text-sm text-muted-foreground">{tc("recovered")}</p>}
      <ChartEditor
        value={text}
        onChange={(value) => {
          setText(value);
          keepDraft(song.id, value);
        }}
        onSave={async () => {
          setSaving(true);
          const kept = sameText(text, content) || (await edit({ kind: "chart", songId: song.id, text: text.trimEnd(), base: content }, song.title));
          setSaving(false);
          if (kept) stop();
          else setFailed(true);
        }}
        onCancel={stop}
        saving={saving}
      />
      <EditError show={failed} />
    </div>
  );
}

const ANSWERS: RehearsalRsvpStatus[] = ["accepted", "maybe", "declined"];

export function RsvpEdit({ rehearsalId, title, date, status }: { rehearsalId: string; title: string; date: string; status: RehearsalRsvpStatus }) {
  const t = useTranslations("offline.edit");
  const te = useTranslations("enums");
  const edit = useOfflineEdit();
  const [failed, setFailed] = useState(false);
  if (!edit) return null;
  return (
    <div className="pb-3">
      <Choices
        label={t("rsvp")}
        value={status}
        options={ANSWERS.map((value) => ({ value, label: te(`rsvp.${value}`) }))}
        onChange={async (value) => setFailed(!(await edit({ kind: "rsvp", rehearsalId, date, status: value }, title)))}
      />
      <EditError show={failed} />
    </div>
  );
}
