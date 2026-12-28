"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChartView } from "@/components/charts/chart-view";
import { SongSheets } from "@/components/sheets/song-sheets";
import { Cover } from "@/components/ui/cover";
import { BAND_SONG_MEMBER_NOTE_MAX, formatMusicalKey, partsFromSections } from "@/lib/band-songs";
import { songTargetBpm } from "@/lib/song-progress";
import type { ChartTarget, OfflineBandSong, OfflineChart, OfflineSnapshot, PlayedSection, Song } from "@/types";
import { ChartEdit, EditableText, SongEdit, useOfflineEdit } from "./offline-edit";
import { SongRecordings } from "./saved-recordings";
import { BackLink, HEADING, LABEL, PILL } from "./offline-kit";

/** songs.notes n'a pas de limite en base : de quoi ecrire, sans coller un livre. */
const SONG_NOTES_MAX = 10_000;
const SIZES = [15, 17, 20, 24, 28];

/** Un morceau de ma biblio. */
export function OfflineSong({ song, snapshot, bestBpm, action }: { song: Song; snapshot: OfflineSnapshot; bestBpm: number | null; action?: ReactNode }) {
  const t = useTranslations("offline.view");
  const te = useTranslations("enums");
  const edit = useOfflineEdit();
  const target = songTargetBpm(song)?.bpm ?? null;
  const chart = snapshot.charts?.[song.id] ?? null;
  return (
    <SongSheet
      userId={snapshot.userId}
      back="#biblio"
      action={action}
      songId={song.id}
      title={song.title}
      artist={song.artist}
      cover={song.cover_url}
      facts={[
        [t("status"), te(`songStatus.${song.status}`)],
        [t("tempo"), target ? `${bestBpm ? `${bestBpm} / ` : ""}${target} BPM` : bestBpm ? `${bestBpm} BPM` : null],
        [t("tuning"), song.tuning === "standard" ? "Standard" : song.tuning],
        [t("capo"), song.capo_position > 0 ? String(song.capo_position) : null],
      ]}
      chart={chart}
      transposeTarget={{ songId: song.id }}
      wrapChart={edit ? (view) => <ChartEdit song={song} content={chart?.content ?? ""}>{view}</ChartEdit> : undefined}
      settings={edit && <SongEdit song={song} />}
      structure={song.tab_sections}
      notes={[
        {
          label: t("notes"),
          value: song.notes,
          max: SONG_NOTES_MAX,
          save: edit && ((text) => edit({ kind: "song_notes", songId: song.id, text, base: song.notes ?? "" }, song.title)),
        },
      ]}
    />
  );
}

/** Une fiche du repertoire d'un groupe : sa feuille, a defaut la mienne. */
export function OfflineBandSongView({ song, bandId, snapshot, mine }: { song: OfflineBandSong; bandId: string; snapshot: OfflineSnapshot; mine: Song | null }) {
  const t = useTranslations("offline.view");
  const tr = useTranslations("repertoire");
  const edit = useOfflineEdit();
  return (
    <SongSheet
      userId={snapshot.userId}
      back={`#biblio/${bandId}`}
      songId={mine?.id}
      title={song.title}
      artist={song.artist}
      cover={song.cover_url}
      facts={[
        [t("key"), formatMusicalKey(song.key_note, song.key_mode, tr)],
        [t("tempo"), song.bpm ? `${song.bpm} BPM` : null],
        [t("tuning"), song.tuning],
        [t("capo"), song.capo ? String(song.capo) : null],
      ]}
      chart={song.chart ?? (mine ? (snapshot.charts?.[mine.id] ?? null) : null)}
      recordings={<SongRecordings userId={snapshot.userId} bandSongId={song.id} />}
      transposeTarget={song.chart || !mine ? { bandSongId: song.id } : { songId: mine.id }}
      structure={song.structure}
      notes={[
        {
          label: t("myNote"),
          value: song.myNote,
          max: BAND_SONG_MEMBER_NOTE_MAX,
          save: edit && ((text) => edit({ kind: "band_note", bandSongId: song.id, text, base: song.myNote ?? "" }, song.title)),
        },
        { label: t("bandNotes"), value: song.notes },
      ]}
    />
  );
}

interface SongSheetProps {
  userId: string;
  back: string;
  /** « Travailler », sous l'en-tete. */
  action?: ReactNode;
  songId?: string;
  title: string;
  artist: string | null;
  cover?: string | null;
  facts: [label: string, value: string | null | undefined][];
  chart: OfflineChart | null;
  structure?: PlayedSection[] | null;
  notes: Note[];
  /** Ou garder ma transposition. */
  transposeTarget: ChartTarget;
  /** Ma feuille : de quoi l'ecrire, autour de sa lecture. */
  wrapChart?: (view: ReactNode) => ReactNode;
  settings?: ReactNode;
  /** Les enregistrements prepares, sur une fiche de groupe. */
  recordings?: ReactNode;
}

interface Note {
  label: string;
  value: string | null | undefined;
  /** Absent : a lire seulement. */
  save?: ((text: string) => Promise<boolean>) | null;
  max?: number;
}

function SongSheet({ userId, back, action, songId, title, artist, cover, facts, chart, structure, notes, transposeTarget, wrapChart, settings, recordings }: SongSheetProps) {
  const t = useTranslations("offline.view");
  const te = useTranslations("offline.edit");
  const parts = partsFromSections(structure);
  const chartView = chart ? <OfflineChartView chart={chart} target={transposeTarget} label={title} /> : <p className="text-sm text-muted-foreground">{t("noChart")}</p>;
  return (
    <article className="space-y-7">
      <header>
        <BackLink href={back} />
        <div className="flex items-center gap-4">
          <Cover src={cover} className="h-20 w-20 rounded-lg" priority />
          <div className="min-w-0">
            <h1 className="break-words font-display text-4xl font-extrabold uppercase leading-[0.95]">{title}</h1>
            {artist && <p className="mt-1 text-muted-foreground">{artist}</p>}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-3 sm:grid-cols-4">
          {facts.filter(([, value]) => value).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className={LABEL}>{label}</dt>
              <dd className="mt-0.5 break-words font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {action && <div className="mt-4">{action}</div>}
      </header>

      {settings}

      {notes.filter((note) => note.value || note.save).map(({ label, value, save, max }) => (
        <Section key={label} title={label}>
          {save ? (
            <EditableText value={value} max={max ?? SONG_NOTES_MAX} empty={te("noNote")} onSave={save} />
          ) : (
            <p className="whitespace-pre-wrap break-words text-[15px]">{value}</p>
          )}
        </Section>
      ))}

      {recordings}

      <Section title={t("chart")}>
        {wrapChart ? wrapChart(chartView) : chartView}
      </Section>

      <SongSheets
        songId={songId}
        title={title}
        artist={artist}
        isPro={false}
        offline={{ userId, heading: t("sheets") }}
      />

      {parts.length > 0 && (
        <Section title={t("structure")}>
          <ol className="divide-y divide-border border-y border-border text-sm">
            {parts.map((part, index) => (
              <li key={index} className="flex justify-between gap-3 py-2">
                <span className="font-semibold">{part.name}</span>
                <span className="tabular text-muted-foreground">{t("measures", { count: part.measures })}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className={`${HEADING} mb-3`}>{title}</h2>
      {children}
    </section>
  );
}

/** La transposition se garde, comme en ligne ; la taille vaut le temps de la lecture. */
function OfflineChartView({ chart, target, label }: { chart: OfflineChart; target: ChartTarget; label: string }) {
  const edit = useOfflineEdit();
  const t = useTranslations("offline.view");
  const tc = useTranslations("charts");
  const [steps, setSteps] = useState(chart.transpose);
  const [size, setSize] = useState(1);
  const shift = (step: number) => {
    const next = (steps + step) % 12;
    setSteps(next);
    void edit?.({ kind: "transpose", target, steps: next }, label);
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" className={PILL} aria-label={tc("down")} onClick={() => shift(-1)}>−</button>
        <span className="min-w-16 text-center text-sm" aria-live="polite">
          {steps === 0 ? tc("original") : tc("shifted", { steps: steps > 0 ? `+${steps}` : String(steps), count: Math.abs(steps) })}
        </span>
        <button type="button" className={PILL} aria-label={tc("up")} onClick={() => shift(1)}>+</button>
        <span className="ml-auto flex gap-2">
          <button type="button" className={PILL} aria-label={t("smaller")} disabled={size === 0} onClick={() => setSize(size - 1)}>A−</button>
          <button type="button" className={PILL} aria-label={t("bigger")} disabled={size === SIZES.length - 1} onClick={() => setSize(size + 1)}>A+</button>
        </span>
      </div>
      <div style={{ fontSize: SIZES[size] }}>
        <ChartView content={chart.content} transpose={steps} />
      </div>
    </>
  );
}
