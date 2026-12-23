"use client";

import { FileAudio, Pause, Play, Repeat, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import { announcePlanLimit } from "@/components/subscription/plan-limit-notice";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import { deleteSongLoop, getPracticeSetup, saveSongLoop } from "@/lib/actions/practice-loops";
import { formatRecordingTime } from "@/lib/band-recordings";
import {
  clampSpeed,
  DEFAULT_SPEED_RAMP,
  loopsToNextStep,
  MAX_SPEED,
  MIN_SPEED,
  rampSpeed,
  sanitizeSpeedRamp,
  SPEED_STEP,
  speedToBpm,
  toPassage,
  type Passage,
  type SpeedRamp,
} from "@/lib/practice-loop";
import {
  PRACTICE_FILE_MAX_BYTES,
  readPracticeFile,
  removePracticeFile,
  savePracticeFile,
  type PracticeFile,
} from "@/lib/offline/practice-files";
import type { PracticeSource, Song, SongLoop } from "@/types";

const RAMP_KEY = "ostinara_speed_ramp";
/** Sans boucle, un tempo compte comme travaille apres ce temps d'ecoute. */
const HELD_SECONDS = 20;

const PILL =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-semibold transition-colors hover:bg-accent disabled:opacity-50";
const FIELD = "min-h-[44px] w-full rounded-xl border border-input bg-background px-3 text-base";
const LABEL = "mb-1 block text-xs font-semibold text-muted-foreground";

interface PracticePlayerProps {
  song: Song;
  isPro: boolean;
  /** Un tempo tenu sur le fichier : propose en fin de session. */
  onWorkedBpm: (bpm: number) => void;
}

/**
 * Travailler un passage : ralentir sans changer la note, boucler, et laisser
 * la vitesse remonter. Le fichier du musicien reste sur son appareil
 * (`practice-files.ts`) ; ses prises, covers et enregistrements de groupe
 * viennent du compte.
 */
export function PracticePlayer({ song, isPro, onWorkedBpm }: PracticePlayerProps) {
  const t = useTranslations("practice.player");
  const locale = useIntlLocale();

  const [userId, setUserId] = useState<string | null>(null);
  const [sources, setSources] = useState<PracticeSource[]>([]);
  const [loops, setLoops] = useState<SongLoop[]>([]);
  const [file, setFile] = useState<PracticeFile | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [sourceKey, setSourceKey] = useState("file");
  const [error, setError] = useState<string | null>(null);

  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [mediaDuration, setMediaDuration] = useState<number | null>(null);
  const [speed, setSpeed] = useState(100);
  const [mark, setMark] = useState<number | null>(null);
  const [passage, setPassage] = useState<Passage | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [ramp, setRamp] = useState<SpeedRamp>(DEFAULT_SPEED_RAMP);
  const [rampOn, setRampOn] = useState(false);
  const [loopCount, setLoopCount] = useState(0);

  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Ou aller une fois le media charge (boucle d'une autre source). */
  const pendingSeek = useRef<number | null>(null);
  const heldSeconds = useRef(0);

  // Le composant est remonte a chaque morceau (`key` cote Jouer).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const setup = await getPracticeSetup(song.id).catch(() => null);
      const stored = setup ? await readPracticeFile(setup.userId, song.id) : null;
      if (cancelled) return;
      if (setup) {
        setUserId(setup.userId);
        setSources(setup.sources);
        setLoops(setup.loops);
      } else {
        setError(t("loadFailed"));
      }
      setFile(stored);
      setReady(true);
      try {
        const raw = window.localStorage.getItem(RAMP_KEY);
        if (raw) setRamp(sanitizeSpeedRamp({ ...DEFAULT_SPEED_RAMP, ...JSON.parse(raw) }));
      } catch {
        // reglages par defaut
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [song.id, t]);

  useEffect(() => {
    const url = file ? URL.createObjectURL(file.blob) : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- l'URL doit etre liberee avec l'effet
    setFileUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const source = sourceKey === "file" ? null : (sources.find((entry) => entry.key === sourceKey) ?? null);
  const mediaUrl = sourceKey === "file" ? fileUrl : (source?.url ?? null);
  const isVideo = sourceKey === "file" ? Boolean(file?.type.startsWith("video/")) : source?.mediaType === "video";
  // Un enregistrement au micro n'annonce pas toujours sa duree au navigateur.
  const duration = mediaDuration ?? source?.durationSeconds ?? null;

  // Le tempo de l'enregistrement d'origine. Celui d'une prise n'est pas connu :
  // on n'affiche alors que le pourcentage. L'objectif du musicien
  // (`target_bpm`) ne sert qu'a defaut, il peut etre plus lent.
  const recordingBpm =
    sourceKey === "file" ? (song.tab_bpm ?? (song.spotify_bpm ? Math.round(song.spotify_bpm) : null) ?? song.target_bpm ?? null) : null;
  const bpm = speedToBpm(speed, recordingBpm);

  const applySpeed = useCallback((value: number) => {
    const next = clampSpeed(value);
    heldSeconds.current = 0;
    setSpeed(next);
    if (mediaRef.current) mediaRef.current.playbackRate = next / 100;
  }, []);

  const markWorked = useCallback(
    (value: number) => {
      const worked = speedToBpm(value, recordingBpm);
      if (worked) onWorkedBpm(worked);
    },
    [recordingBpm, onWorkedBpm]
  );

  const looping = isPro && passage !== null;

  /** La fin du passage : on repart, on compte, et la vitesse monte s'il le faut. */
  const wrap = useCallback(() => {
    const media = mediaRef.current;
    if (!media || !passage) return;
    media.currentTime = passage.start;
    if (media.paused) void media.play().catch(() => undefined);
    markWorked(speed);
    const count = loopCount + 1;
    setLoopCount(count);
    if (rampOn) {
      const next = rampSpeed(count, ramp);
      if (next !== speed) applySpeed(next);
    }
  }, [passage, speed, loopCount, rampOn, ramp, applySpeed, markWorked]);

  // `timeupdate` ne passe que 4 fois par seconde : la boucle depasserait.
  useEffect(() => {
    if (!playing || !looping || !passage) return;
    let frame = 0;
    const tick = () => {
      const media = mediaRef.current;
      if (media && media.currentTime >= passage.end) wrap();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, looping, passage, wrap]);

  const onTimeUpdate = (event: React.SyntheticEvent<HTMLMediaElement>) => {
    const time = event.currentTarget.currentTime;
    const delta = time - position;
    setPosition(time);
    // Onglet en arriere-plan : `requestAnimationFrame` dort, pas cet evenement.
    if (looping && passage && time >= passage.end + 0.05) return wrap();
    if (!looping && playing && delta > 0 && delta < 1) {
      heldSeconds.current += delta;
      if (heldSeconds.current >= HELD_SECONDS) {
        heldSeconds.current = 0;
        markWorked(speed);
      }
    }
  };

  const seek = (seconds: number) => {
    const media = mediaRef.current;
    if (!media) return;
    media.currentTime = Math.max(0, Math.min(duration ?? seconds, seconds));
    setPosition(media.currentTime);
  };

  const togglePlay = () => {
    const media = mediaRef.current;
    if (!media) return;
    if (!media.paused) return media.pause();
    if (looping && passage && (media.currentTime < passage.start || media.currentTime >= passage.end)) {
      media.currentTime = passage.start;
    }
    void media.play().catch(() => setError(t("playFailed")));
  };

  const resetPassage = () => {
    setPassage(null);
    setMark(null);
    setLoopCount(0);
    setRampOn(false);
    setName("");
  };

  const changeSource = (key: string) => {
    mediaRef.current?.pause();
    resetPassage();
    setError(null);
    setPosition(0);
    setMediaDuration(null);
    setSourceKey(key);
  };

  const pickFile = async (picked: File | undefined) => {
    if (!picked || !userId) return;
    setError(null);
    if (!/^(audio|video)\//.test(picked.type)) return setError(t("wrongType"));
    if (picked.size > PRACTICE_FILE_MAX_BYTES) return setError(t("tooLarge"));
    try {
      const saved = await savePracticeFile(userId, song.id, picked);
      changeSource("file");
      setFile(saved);
    } catch (saveError) {
      console.error("Error saving practice file:", saveError);
      setError(t("deviceFull"));
    }
  };

  const removeFile = async () => {
    if (!userId) return;
    try {
      await removePracticeFile(userId, song.id);
      changeSource("file");
      setFile(null);
    } catch {
      setError(t("removeFailed"));
    }
  };

  const setMarkHere = () => {
    const here = mediaRef.current?.currentTime ?? position;
    if (mark === null) {
      setPassage(null);
      setMark(here);
      return;
    }
    const next = toPassage(mark, here, duration);
    if (!next) return setError(t("tooShort"));
    setError(null);
    setMark(null);
    setPassage(next);
    setLoopCount(0);
  };

  const nudge = (edge: "start" | "end", delta: number) => {
    if (!passage) return;
    const next =
      edge === "start"
        ? toPassage(Math.min(passage.start + delta, passage.end - 0.5), passage.end, duration)
        : toPassage(passage.start, Math.max(passage.end + delta, passage.start + 0.5), duration);
    if (next) setPassage(next);
  };

  const loadLoop = (loop: SongLoop) => {
    if (loop.source !== sourceKey) {
      changeSource(loop.source);
      pendingSeek.current = loop.start;
    } else {
      seek(loop.start);
    }
    setMark(null);
    setPassage({ start: loop.start, end: loop.end });
    setLoopCount(0);
    setRampOn(false);
    applySpeed(loop.speed);
  };

  const saveLoop = async () => {
    if (!passage) return;
    setSaving(true);
    setError(null);
    const result = await saveSongLoop({
      songId: song.id,
      source: sourceKey,
      name: name.trim() || t("defaultName", { count: loops.length + 1 }),
      ...passage,
      speed,
    });
    setSaving(false);
    if (!result.success || !result.loop) {
      announcePlanLimit(result);
      return setError(result.error ?? t("saveFailed"));
    }
    const saved = result.loop;
    setLoops((all) => [...all, saved].sort((a, b) => a.start - b.start));
    setName("");
  };

  const removeLoop = async (id: string) => {
    const result = await deleteSongLoop(id);
    if (result.success) setLoops((all) => all.filter((loop) => loop.id !== id));
    else setError(result.error ?? null);
  };

  const commitRamp = (next: SpeedRamp) => {
    const clean = sanitizeSpeedRamp(next);
    setRamp(clean);
    try {
      window.localStorage.setItem(RAMP_KEY, JSON.stringify(clean));
    } catch {
      // vaut pour la seance
    }
    return clean;
  };

  const toggleRamp = (on: boolean) => {
    setRampOn(on);
    setLoopCount(0);
    if (on) applySpeed(commitRamp(ramp).from);
  };

  const sourceLabel = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
    return (entry: PracticeSource) =>
      `${t(`kind.${entry.kind}`)} · ${entry.label || format.format(new Date(entry.date))}`;
  }, [locale, t]);

  if (!ready) return <p className="py-3 text-sm text-muted-foreground">{t("loading")}</p>;

  // Une boucle dont la source n'existe plus ici (prise effacee) reste cachee.
  const usableLoops = loops.filter((loop) => loop.source === "file" || sources.some((entry) => entry.key === loop.source));
  const nextStep = loopsToNextStep(loopCount, ramp);
  const percent = (seconds: number) => (duration ? Math.min(100, (seconds / duration) * 100) : 0);

  const mediaProps = {
    ref: (element: HTMLMediaElement | null) => {
      mediaRef.current = element;
    },
    src: mediaUrl ?? undefined,
    preload: "metadata" as const,
    onLoadedMetadata: (event: React.SyntheticEvent<HTMLMediaElement>) => {
      const media = event.currentTarget;
      // La note ne bouge pas quand on ralentit (vrai par defaut, dit pour Safari).
      media.preservesPitch = true;
      media.playbackRate = speed / 100;
      if (Number.isFinite(media.duration) && media.duration > 0) setMediaDuration(media.duration);
      if (pendingSeek.current !== null) {
        media.currentTime = pendingSeek.current;
        pendingSeek.current = null;
      }
    },
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onTimeUpdate,
    // Un passage qui va jusqu'au bout du fichier boucle aussi.
    onEnded: () => {
      if (looping) wrap();
    },
    onError: () => {
      if (mediaUrl) setError(t("playFailed"));
    },
  };

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,video/*"
        className="hidden"
        onChange={(event) => {
          void pickFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {sources.length > 0 && (
        <div>
          <label htmlFor="practice-source" className={LABEL}>{t("source")}</label>
          <select
            id="practice-source"
            value={sourceKey}
            onChange={(event) => changeSource(event.target.value)}
            className={FIELD}
          >
            <option value="file">{file ? file.name : t("myFile")}</option>
            {sources.map((entry) => (
              <option key={entry.key} value={entry.key}>{sourceLabel(entry)}</option>
            ))}
          </select>
        </div>
      )}

      {sourceKey === "file" && !file ? (
        <div className="rounded-2xl border border-dashed border-border p-5 text-center">
          <button type="button" onClick={() => inputRef.current?.click()} disabled={!userId} className={PILL}>
            <FileAudio className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {t("addFile")}
          </button>
          <p className="mx-auto mt-3 max-w-xs text-xs text-muted-foreground">{t("fileHint")}</p>
        </div>
      ) : (
        <>
          {sourceKey === "file" && file && (
            <div className="flex items-center gap-2 text-sm">
              <FileAudio className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="min-h-[36px] px-1 text-xs font-semibold underline underline-offset-2"
              >
                {t("replace")}
              </button>
              <button
                type="button"
                onClick={() => void removeFile()}
                className="min-h-[36px] px-1 text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-destructive"
              >
                {t("remove")}
              </button>
            </div>
          )}

          {isVideo ? (
            <video key={sourceKey} {...mediaProps} playsInline className="max-h-[40vh] w-full rounded-xl bg-black" />
          ) : (
            <audio key={sourceKey} {...mediaProps} />
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!mediaUrl}
              aria-label={playing ? t("pause") : t("play")}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {playing ? <Pause className="h-6 w-6 fill-current" aria-hidden="true" /> : <Play className="h-6 w-6 fill-current" aria-hidden="true" />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="relative">
                {(passage || mark !== null) && duration && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 h-5 -translate-y-1/2 rounded bg-primary/25"
                    style={
                      passage
                        ? { left: `${percent(passage.start)}%`, width: `${percent(passage.end) - percent(passage.start)}%` }
                        : { left: `${percent(mark ?? 0)}%`, width: "3px" }
                    }
                  />
                )}
                <input
                  type="range"
                  min={0}
                  max={duration ?? 0}
                  step={0.1}
                  value={Math.min(position, duration ?? position)}
                  disabled={!duration}
                  onChange={(event) => seek(Number(event.target.value))}
                  aria-label={t("position")}
                  aria-valuetext={formatRecordingTime(position)}
                  className="relative block w-full accent-[var(--primary)]"
                />
              </div>
              <p className="tabular flex justify-between font-mono text-[11px] text-muted-foreground">
                <span>{formatRecordingTime(position)}</span>
                <span>{duration ? formatRecordingTime(duration) : ""}</span>
              </p>
            </div>
          </div>

          {/* Vitesse : gratuite pour tous */}
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="practice-speed" className="text-sm font-semibold">{t("speed")}</label>
              <span className="tabular font-display text-3xl font-extrabold leading-none">
                {speed}<span className="text-lg text-muted-foreground"> %</span>
                {bpm && <span className="ml-2 text-lg text-primary">{bpm} BPM</span>}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button type="button" onClick={() => applySpeed(speed - SPEED_STEP)} disabled={rampOn || speed <= MIN_SPEED} aria-label={t("slower")} className={`${PILL} w-14 px-0`}>
                −{SPEED_STEP}
              </button>
              <input
                id="practice-speed"
                type="range"
                min={MIN_SPEED}
                max={MAX_SPEED}
                step={1}
                value={speed}
                disabled={rampOn}
                onChange={(event) => applySpeed(Number(event.target.value))}
                aria-valuetext={`${speed} %`}
                className="min-w-0 flex-1 accent-[var(--primary)]"
              />
              <button type="button" onClick={() => applySpeed(speed + SPEED_STEP)} disabled={rampOn || speed >= MAX_SPEED} aria-label={t("faster")} className={`${PILL} w-14 px-0`}>
                +{SPEED_STEP}
              </button>
            </div>
            {bpm && <p className="mt-1.5 text-xs text-muted-foreground">{t("bpmHint")}</p>}
          </div>

          {/* Boucle : Pro et Band */}
          {!isPro ? (
            <ProUpsell source="loops" compact feature={t("upsell")} description="" />
          ) : (
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={setMarkHere} disabled={!mediaUrl} className={PILL}>
                  <Repeat className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {mark !== null ? t("endHere") : passage ? t("newLoop") : t("startHere")}
                </button>
                {(passage || mark !== null) && (
                  <button type="button" onClick={resetPassage} className={PILL}>
                    <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {t("clear")}
                  </button>
                )}
                {passage && <span className="tabular text-sm text-muted-foreground" aria-live="polite">{t("count", { count: loopCount })}</span>}
              </div>
              {mark === null && !passage && <p className="text-xs text-muted-foreground">{t("loopHint")}</p>}

              {passage && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    {(["start", "end"] as const).map((edge) => (
                      <div key={edge}>
                        <p className={LABEL}>{t(edge)}</p>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => nudge(edge, -0.1)} aria-label={t("earlier", { edge })} className={`${PILL} w-11 px-0`}>−</button>
                          <span className="tabular flex-1 text-center font-mono text-sm">{passage[edge].toFixed(1)} s</span>
                          <button type="button" onClick={() => nudge(edge, 0.1)} aria-label={t("later", { edge })} className={`${PILL} w-11 px-0`}>+</button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <label className="flex min-h-[44px] items-center justify-between gap-3 text-sm font-semibold">
                    <span>{t("ramp")}</span>
                    <input type="checkbox" role="switch" checked={rampOn} onChange={(event) => toggleRamp(event.target.checked)} className="h-5 w-5" />
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(["from", "to", "step", "every"] as const).map((field) => (
                      <div key={field}>
                        <label htmlFor={`speed-ramp-${field}`} className={LABEL}>{t(`rampFields.${field}`)}</label>
                        <input
                          id={`speed-ramp-${field}`}
                          type="number"
                          inputMode="numeric"
                          value={ramp[field] || ""}
                          disabled={rampOn}
                          onChange={(event) => setRamp({ ...ramp, [field]: Number(event.target.value) })}
                          onBlur={() => commitRamp(ramp)}
                          className={`${FIELD} px-2 disabled:opacity-60`}
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground" aria-live="polite">
                    {!rampOn
                      ? t("rampHint", { ...ramp })
                      : nextStep === null
                        ? t("rampTop", { speed: ramp.to })
                        : t("rampNext", { count: nextStep, speed: Math.min(ramp.to, speed + ramp.step) })}
                  </p>

                  <div className="flex gap-2">
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={60}
                      placeholder={t("namePlaceholder")}
                      aria-label={t("name")}
                      className={FIELD}
                    />
                    <button type="button" onClick={() => void saveLoop()} disabled={saving} className={`${PILL} shrink-0`}>
                      {saving ? t("saving") : t("save")}
                    </button>
                  </div>
                </>
              )}

              {usableLoops.length > 0 && (
                <ul className="divide-y divide-border border-y border-border">
                  {usableLoops.map((loop) => (
                    <li key={loop.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => loadLoop(loop)}
                        className="flex min-h-[48px] min-w-0 flex-1 items-center justify-between gap-3 text-left text-sm transition-colors hover:bg-accent/50"
                      >
                        <span className="truncate font-semibold">{loop.name}</span>
                        <span className="tabular shrink-0 font-mono text-xs text-muted-foreground">
                          {formatRecordingTime(loop.start)} - {formatRecordingTime(loop.end)} · {loop.speed} %
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeLoop(loop.id)}
                        aria-label={t("deleteLoop", { name: loop.name })}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
