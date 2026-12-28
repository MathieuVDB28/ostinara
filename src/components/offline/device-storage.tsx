"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { formatBytes } from "@/lib/band-recordings";
import { readSnapshot } from "@/lib/offline/db";
import { listPracticeFiles, removePracticeFile, type StoredPracticeFile } from "@/lib/offline/practice-files";
import { cleanRecordings, listRecordings, removeRecording, updateRecording } from "@/lib/offline/recordings";
import { listAllSheets, removeSheet, type StoredSheet } from "@/lib/offline/song-sheets";
import { listSavedStages, type SavedStage } from "@/lib/offline/stage";
import type { OfflineSnapshot, SavedRecording } from "@/types";
import { Empty, HEADING, LABEL, PILL, useOfflineLocale } from "./offline-kit";
import { RecordingPlayer } from "./saved-recordings";

interface DeviceState {
  snapshot: OfflineSnapshot | null;
  stages: SavedStage[];
  recordings: SavedRecording[];
  sheets: StoredSheet[];
  files: StoredPracticeFile[];
  /** Tout ce que le navigateur compte pour l'app, fichiers de l'app compris. */
  usage: number | null;
}

/** « Sur cet appareil » : ce qui marche sans reseau, la place prise, et le menage. */
export function DeviceStorage({ userId }: { userId: string }) {
  const t = useTranslations("offline.device");
  const locale = useOfflineLocale();
  const [state, setState] = useState<DeviceState | null>(null);

  const load = useCallback(async () => {
    await cleanRecordings(userId);
    const [snapshot, recordings, sheets, files, estimate] = await Promise.all([
      readSnapshot(),
      listRecordings(userId),
      listAllSheets(userId),
      listPracticeFiles(userId),
      navigator.storage?.estimate?.().catch(() => null) ?? null,
    ]);
    return {
      snapshot: snapshot?.userId === userId ? snapshot : null,
      stages: listSavedStages(),
      recordings,
      sheets,
      files,
      usage: estimate?.usage ?? null,
    };
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    void load().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const change = async (action: Promise<void>) => {
    await action.catch(() => undefined);
    setState(await load());
  };
  const day = (value: number | string) => new Date(value).toLocaleDateString(locale, { day: "numeric", month: "long" });
  const size = (list: { bytes: number }[]) => formatBytes(list.reduce((sum, one) => sum + one.bytes, 0), locale);
  const songTitle = (id: string) => state?.snapshot?.songs.find((song) => song.id === id)?.title ?? null;

  return (
    <>
      <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">{t("title")}</h1>
      {!state ? (
        <div className="mt-6 h-40 animate-pulse rounded-2xl bg-muted" />
      ) : (
        <>
          {state.usage !== null && <p className="mt-3 text-sm text-muted-foreground">{t("usage", { size: formatBytes(state.usage, locale) })}</p>}

          <Block title={t("copy")}>
            {state.snapshot ? (
              <p className="mt-2 text-sm">
                {t("copyHint", {
                  date: new Date(state.snapshot.generatedAt).toLocaleString(locale, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }),
                  songs: state.snapshot.songs.length,
                })}
              </p>
            ) : (
              <Empty>{t("noCopy")}</Empty>
            )}
            {state.stages.length > 0 && (
              <p className="mt-1 text-sm text-muted-foreground">{t("stages", { names: state.stages.map((stage) => stage.name).join(", ") })}</p>
            )}
          </Block>

          <Block title={t("recordings")} aside={state.recordings.length > 0 ? size(state.recordings) : null}>
            {state.recordings.length === 0 && <Empty>{t("noRecordings")}</Empty>}
            <ul>
              {state.recordings.map((one) => (
                <li key={one.id} className="border-b border-border py-3">
                  <p className="break-words font-semibold">{one.title}</p>
                  <p className="text-sm text-muted-foreground">{[one.songTitle, one.bandName, formatBytes(one.bytes, locale)].filter(Boolean).join(" · ")}</p>
                  <p className="text-sm text-muted-foreground">{one.kept ? t("kept") : t("until", { date: day(one.until) })}</p>
                  <RecordingPlayer recording={one} />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" aria-pressed={one.kept} className={`${PILL} ${one.kept ? "border-foreground bg-secondary" : ""}`}
                      onClick={() => change(updateRecording({ ...one, kept: !one.kept }))}>
                      {one.kept ? t("unkeep") : t("keep")}
                    </button>
                    <button type="button" className={PILL} aria-label={t("removeOne", { name: one.title })} onClick={() => change(removeRecording(userId, one.id))}>
                      {t("remove")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </Block>

          {/* Eux n'existent qu'ici : on demande avant d'effacer. */}
          {state.sheets.length > 0 && (
            <Block title={t("sheets")} aside={size(state.sheets)}>
              <OwnFiles
                files={state.sheets.map((one) => ({ id: one.id, name: one.name, about: (one.songId && songTitle(one.songId)) || null, bytes: one.bytes }))}
                onRemove={(id) => change(removeSheet(id))}
              />
            </Block>
          )}
          {state.files.length > 0 && (
            <Block title={t("files")} aside={size(state.files)}>
              <OwnFiles
                files={state.files.map((one) => ({ id: one.songId, name: one.name, about: songTitle(one.songId), bytes: one.bytes }))}
                onRemove={(id) => change(removePracticeFile(userId, id))}
              />
            </Block>
          )}
        </>
      )}
    </>
  );
}

function Block({ title, aside, children }: { title: string; aside?: string | null; children: ReactNode }) {
  return (
    <section className="mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={HEADING}>{title}</h2>
        {aside && <span className={`${LABEL} tabular`}>{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function OwnFiles({ files, onRemove }: { files: { id: string; name: string; about: string | null; bytes: number }[]; onRemove: (id: string) => void }) {
  const t = useTranslations("offline.device");
  const locale = useOfflineLocale();
  return (
    <ul>
      {files.map((file) => (
        <li key={file.id} className="flex items-center gap-3 border-b border-border py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{file.name}</p>
            <p className="truncate text-sm text-muted-foreground">{[file.about, formatBytes(file.bytes, locale)].filter(Boolean).join(" · ")}</p>
          </div>
          <button type="button" className={PILL} aria-label={t("removeOne", { name: file.name })}
            onClick={() => window.confirm(t("removeOwn", { name: file.name })) && onRemove(file.id)}>
            {t("remove")}
          </button>
        </li>
      ))}
    </ul>
  );
}
