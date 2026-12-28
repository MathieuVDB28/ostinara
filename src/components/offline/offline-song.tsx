"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChartView } from "@/components/charts/chart-view";
import { SongSheets } from "@/components/sheets/song-sheets";
import { Cover } from "@/components/ui/cover";
import { formatMusicalKey, partsFromSections } from "@/lib/band-songs";
import { songTargetBpm } from "@/lib/song-progress";
import type { OfflineBandSong, OfflineChart, OfflineSnapshot, PlayedSection, Song } from "@/types";
import { BackLink, HEADING, LABEL, PILL } from "./offline-kit";

const SIZES = [15, 17, 20, 24, 28];

/** Un morceau de ma biblio. */
export function OfflineSong({ song, snapshot, bestBpm, action }: { song: Song; snapshot: OfflineSnapshot; bestBpm: number | null; action?: ReactNode }) {
  const t = useTranslations("offline.view");
  const te = useTranslations("enums");
  const target = songTargetBpm(song)?.bpm ?? null;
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
      chart={snapshot.charts?.[song.id] ?? null}
      structure={song.tab_sections}
      notes={[[t("notes"), song.notes]]}
    />
  );
}

/** Une fiche du repertoire d'un groupe : sa feuille, a defaut la mienne. */
export function OfflineBandSongView({ song, bandId, snapshot, mine }: { song: OfflineBandSong; bandId: string; snapshot: OfflineSnapshot; mine: Song | null }) {
  const t = useTranslations("offline.view");
  const tr = useTranslations("repertoire");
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
      structure={song.structure}
      notes={[[t("myNote"), song.myNote], [t("bandNotes"), song.notes]]}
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
  notes: [label: string, value: string | null | undefined][];
}

function SongSheet({ userId, back, action, songId, title, artist, cover, facts, chart, structure, notes }: SongSheetProps) {
  const t = useTranslations("offline.view");
  const parts = partsFromSections(structure);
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

      {notes.filter(([, value]) => value).map(([label, value]) => (
        <Section key={label} title={label}>
          <p className="whitespace-pre-wrap break-words text-[15px]">{value}</p>
        </Section>
      ))}

      <Section title={t("chart")}>
        {chart ? <OfflineChartView chart={chart} /> : <p className="text-sm text-muted-foreground">{t("noChart")}</p>}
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

/** Transposer et agrandir valent le temps de la lecture : rien n'est enregistre. */
function OfflineChartView({ chart }: { chart: OfflineChart }) {
  const t = useTranslations("offline.view");
  const tc = useTranslations("charts");
  const [steps, setSteps] = useState(chart.transpose);
  const [size, setSize] = useState(1);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" className={PILL} aria-label={tc("down")} onClick={() => setSteps((steps - 1) % 12)}>−</button>
        <span className="min-w-16 text-center text-sm" aria-live="polite">
          {steps === 0 ? tc("original") : tc("shifted", { steps: steps > 0 ? `+${steps}` : String(steps), count: Math.abs(steps) })}
        </span>
        <button type="button" className={PILL} aria-label={tc("up")} onClick={() => setSteps((steps + 1) % 12)}>+</button>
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
