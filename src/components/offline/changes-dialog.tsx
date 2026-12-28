"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { QueuedChange } from "@/lib/offline/changes";
import { useOffline } from "./offline-provider";
import { LABEL, PILL } from "./offline-kit";

/**
 * Au retour du reseau, ce qui demande un choix : un texte modifie des deux
 * cotes, ou une modification que l'app n'a pas pu envoyer.
 */
export function ChangesDialog({ entries, onClose }: { entries: QueuedChange[]; onClose: () => void }) {
  const t = useTranslations("offline.changes");
  const { resolveChange, isSyncing } = useOffline();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="offline-changes-title" tabIndex={-1}
        className="relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-border bg-background p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] shadow-md outline-none sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <h2 id="offline-changes-title" className="font-display text-3xl font-extrabold uppercase leading-none">{t("title")}</h2>
          <button type="button" onClick={onClose} aria-label={t("close")} className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-accent">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <ul className="mt-2 divide-y divide-border">
          {entries.map((entry) => (
            <li key={entry.key} className="py-5">
              <p className={LABEL}>{t(`kinds.${entry.change.kind}`)}</p>
              <p className="mt-0.5 font-semibold">{entry.label}</p>
              {entry.theirs !== undefined && "text" in entry.change ? (
                <>
                  <p className="mt-1 text-sm text-muted-foreground">{t("conflict")}</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Version title={t("mine")} text={entry.change.text} action={t("keepMine")} disabled={isSyncing} onKeep={() => resolveChange(entry, "mine")} />
                    <Version title={t("theirs")} text={entry.theirs} action={t("keepTheirs")} disabled={isSyncing} onKeep={() => resolveChange(entry, "theirs")} />
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm text-destructive">{entry.error}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={isSyncing} onClick={() => resolveChange(entry, "mine")} className={PILL}>{t("retry")}</button>
                    <button type="button" disabled={isSyncing} onClick={() => resolveChange(entry, "theirs")} className={PILL}>{t("drop")}</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Version({ title, text, action, disabled, onKeep }: { title: string; text: string; action: string; disabled: boolean; onKeep: () => void }) {
  const t = useTranslations("offline.changes");
  return (
    <div className="flex flex-col rounded-xl border border-border p-3">
      <p className={LABEL}>{title}</p>
      <p className="mt-2 max-h-52 flex-1 overflow-y-auto whitespace-pre-wrap break-words text-sm">
        {text.trim() ? text : <span className="text-muted-foreground">{t("empty")}</span>}
      </p>
      <button type="button" disabled={disabled} onClick={onKeep} className={`${PILL} mt-3 w-full`}>{action}</button>
    </div>
  );
}
