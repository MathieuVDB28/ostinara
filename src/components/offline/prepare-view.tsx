"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import { Icon } from "@/components/ui/icon";
import { signRecordingDownload } from "@/lib/actions/prepare";
import { formatBytes, formatRecordingTime } from "@/lib/band-recordings";
import { useWakeLock } from "@/lib/hooks/use-wake-lock";
import { markPrepared } from "@/lib/offline/prepared";
import { downloadFile, listRecordings, RECORDING_KEEP_MS, saveRecording, updateRecording } from "@/lib/offline/recordings";
import { keepStageOffline } from "@/lib/offline/stage";
import type { Preparation, SavedRecording } from "@/types";
import { HEADING, PILL } from "./offline-kit";
import { useOffline } from "./offline-provider";

type Step = "choose" | "working" | "done";
type Failure = "network" | "full" | "gone";

/** Tout avoir sur l'appareil : la copie de l'app, le mode scene, et les sons choisis. */
export function PrepareView({ preparation }: { preparation: Preparation }) {
  const t = useTranslations("offline.prepare");
  const locale = useIntlLocale();
  const { userId, refreshSnapshot } = useOffline();
  const { recordings, eventKey, setlistId, setlistName } = preparation;
  const until = preparation.eventEnd + RECORDING_KEEP_MS;

  const [saved, setSaved] = useState<Map<string, SavedRecording> | null>(null);
  // L'audio d'avance ; une video peut peser 500 Mo, on la choisit.
  const [chosen, setChosen] = useState(() => new Set(recordings.filter((one) => one.mediaType === "audio").map((one) => one.id)));
  const [step, setStep] = useState<Step>("choose");
  const [loaded, setLoaded] = useState(0);
  const [current, setCurrent] = useState<string | null>(null);
  const [failures, setFailures] = useState<Map<string, Failure>>(new Map());
  const [copied, setCopied] = useState({ snapshot: true, stage: true });
  const abort = useRef<AbortController | null>(null);
  useWakeLock(step === "working");

  useEffect(() => {
    let cancelled = false;
    void (userId ? listRecordings(userId) : Promise.resolve([])).then((list) => {
      if (!cancelled) setSaved(new Map(list.map((one) => [one.id, one])));
    });
    return () => {
      cancelled = true;
      abort.current?.abort();
    };
  }, [userId]);

  const todo = recordings.filter((one) => chosen.has(one.id) && !saved?.has(one.id));
  const total = todo.reduce((sum, one) => sum + one.bytes, 0);

  const prepare = async () => {
    if (!userId || !saved) return;
    const controller = new AbortController();
    abort.current = controller;
    setStep("working");
    setLoaded(0);
    const failed = new Map<string, Failure>();
    const kept = new Map(saved);

    const [snapshot, stage] = await Promise.all([refreshSnapshot(), keepStageOffline(setlistId, setlistName)]);
    setCopied({ snapshot, stage });

    // Deja la pour une autre date : il reste jusqu'a la plus lointaine.
    for (const one of recordings) {
      const mine = kept.get(one.id);
      if (!mine || !chosen.has(one.id) || mine.until >= until) continue;
      const next = { ...mine, until };
      await updateRecording(next).then(() => kept.set(one.id, next)).catch(() => undefined);
    }

    let before = 0;
    // Un par un : sur un reseau faible, mieux vaut un fichier entier que trois moities.
    for (const one of todo) {
      if (controller.signal.aborted) break;
      setCurrent(one.id);
      const start = before;
      try {
        const free = await navigator.storage?.estimate?.().catch(() => null);
        if (free?.quota && free.usage !== undefined && free.quota - free.usage < one.bytes * 1.1) {
          failed.set(one.id, "full");
          before += one.bytes;
          continue;
        }
        const url = await signRecordingDownload(one.id);
        if (!url) {
          failed.set(one.id, "gone");
          before += one.bytes;
          continue;
        }
        const file = await downloadFile(url, one.mimeType, (bytes) => setLoaded(start + Math.min(bytes, one.bytes || bytes)), controller.signal);
        const entry: SavedRecording = {
          id: one.id,
          userId,
          bandName: preparation.bandName,
          bandSongId: one.bandSongId,
          songTitle: one.songTitle,
          title: one.title,
          mediaType: one.mediaType,
          bytes: file.size,
          durationSeconds: one.durationSeconds,
          until,
          kept: false,
        };
        await saveRecording(entry, file);
        kept.set(one.id, entry);
      } catch (error) {
        if (controller.signal.aborted) break;
        const full = error instanceof DOMException && error.name === "QuotaExceededError";
        if (!full) console.error("Error keeping recording:", error);
        failed.set(one.id, full ? "full" : "network");
      }
      before += one.bytes;
      setLoaded(before);
    }

    setCurrent(null);
    setSaved(kept);
    setFailures(failed);
    if (controller.signal.aborted) return setStep("choose");
    // Il manque quelque chose : l'encart de l'accueil doit continuer d'en parler.
    // Un fichier retire du groupe ne reviendra pas : inutile d'insister.
    if (snapshot && [...failed.values()].every((reason) => reason === "gone")) markPrepared(eventKey);
    setStep("done");
  };

  const when = preparation.startsAt
    ? new Date(preparation.startsAt).toLocaleString(locale, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
    : preparation.concertDate
      ? new Date(`${preparation.concertDate}T00:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
      : null;
  const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
  const allReady = failures.size === 0 && copied.snapshot && copied.stage;

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/setlists/${setlistId}`} className="-ml-1 mb-2 inline-flex min-h-[36px] items-center gap-1 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground">
        <Icon name="chevron_left" className="h-4 w-4" />
        {setlistName}
      </Link>
      <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">{t("title")}</h1>
      <p className="mt-3 font-semibold">{preparation.title}</p>
      <p className="text-sm text-muted-foreground">{[preparation.bandName, when].filter(Boolean).join(" · ")}</p>

      {!preparation.active ? (
        <p className="mt-6 border-y border-border py-4 text-sm">{t("inactive")}</p>
      ) : (
        <>
          <section className="mt-8">
            <h2 className={HEADING}>{t("setlist")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("setlistHint", { count: preparation.songCount })}</p>
          </section>

          <section className="mt-8">
            <h2 className={HEADING}>{t("recordings")}</h2>
            {recordings.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">{t("noRecordings")}</p>
            ) : (
              <ul className="mt-2 border-t border-border">
                {recordings.map((one) => {
                  const here = saved?.has(one.id) ?? false;
                  const failure = failures.get(one.id);
                  return (
                    <li key={one.id} className="border-b border-border">
                      <label className="flex min-h-[60px] cursor-pointer items-center gap-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={here || chosen.has(one.id)}
                          disabled={here || step === "working"}
                          onChange={(event) => {
                            const next = new Set(chosen);
                            if (event.target.checked) next.add(one.id);
                            else next.delete(one.id);
                            setChosen(next);
                          }}
                          className="h-5 w-5 shrink-0 accent-primary"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold">{one.title}</span>
                          <span className="block text-sm text-muted-foreground">
                            {[one.songTitle, one.mediaType === "video" ? t("video") : null, one.durationSeconds ? formatRecordingTime(one.durationSeconds) : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {failure && !here && <span className="block text-sm text-destructive">{t(`failures.${failure}`)}</span>}
                        </span>
                        <span className="tabular shrink-0 text-right text-xs text-muted-foreground">
                          {here ? t("here") : current === one.id ? t("downloading") : one.bytes > 0 ? formatBytes(one.bytes, locale) : ""}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="mt-6" aria-live="polite">
            {step === "working" ? (
              <>
                <div role="progressbar" aria-label={t("title")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">{t("keepOpen")}</p>
                  <button type="button" onClick={() => abort.current?.abort()} className={PILL}>{t("stop")}</button>
                </div>
              </>
            ) : (
              <>
                {step === "done" && (
                  <div className="mb-4 border-y border-border py-4">
                    <p className="flex items-center gap-2 font-semibold">
                      <Icon name={allReady ? "check_circle" : "cloud_off"} className="h-5 w-5" />
                      {allReady ? t("ready") : t("partly")}
                    </p>
                    {!copied.snapshot && <p className="mt-1 text-sm text-destructive">{t("snapshotFailed")}</p>}
                    {!copied.stage && <p className="mt-1 text-sm text-destructive">{t("stageFailed")}</p>}
                    <p className="mt-1 text-sm text-muted-foreground">{t("readyHint")}</p>
                    <Link href="/profil/reglages/appareil" className="mt-2 inline-block text-sm font-semibold underline underline-offset-2">{t("seeDevice")}</Link>
                  </div>
                )}
                {!(step === "done" && allReady && todo.length === 0) && (
                  <button
                    type="button"
                    onClick={prepare}
                    disabled={!saved || !userId}
                    className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Icon name="download" className="h-5 w-5" />
                    {step === "done" ? t("again") : total > 0 ? t("goSize", { size: formatBytes(total, locale) }) : t("go")}
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
