"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Cover } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icon";
import { rehearsalSongKey } from "@/lib/rehearsal-log";
import { songTempoProgress } from "@/lib/song-progress";
import type { SavedStage } from "@/lib/offline/stage";
import { stageHref } from "@/lib/stage";
import type { OfflineSetlist, OfflineSnapshot } from "@/types";
import { OfflineAlbums } from "./offline-albums";
import { BackLink, Empty, PILL, useOfflineLocale } from "./offline-kit";

const STATUS_ORDER = { learning: 0, want_to_learn: 1, mastered: 2 } as const;

/** Mes morceaux, le repertoire de chaque groupe, et les setlists. */
export function OfflineLibrary({ snapshot, bestBpm, shelf = "songs" }: { snapshot: OfflineSnapshot; bestBpm: Map<string, number>; shelf?: string }) {
  const t = useTranslations("offline.view");
  const te = useTranslations("enums");
  const locale = useOfflineLocale();
  const [query, setQuery] = useState("");
  const bands = snapshot.bands ?? [];
  const band = bands.find((one) => one.id === shelf);
  const current = band ? band.id : shelf === "setlists" || (shelf === "albums" && snapshot.albums) ? shelf : "songs";
  const wanted = rehearsalSongKey(query).replace("|", "");
  const matches = (song: { title: string; artist?: string | null }) => rehearsalSongKey(song.title, song.artist).includes(wanted);

  const shelves = [
    { id: "songs", label: t("mySongs") },
    ...bands.map((one) => ({ id: one.id, label: one.name })),
    { id: "setlists", label: t("setlists") },
    ...(snapshot.albums ? [{ id: "albums", label: t("albums") }] : []),
  ];
  const songs = band
    ? band.songs.filter(matches).map((song) => ({
        id: song.id, href: `#repertoire/${song.id}`, title: song.title, artist: song.artist, cover: song.cover_url,
        info: song.bpm ? `${song.bpm} BPM` : null, hasChart: Boolean(song.chart),
      }))
    : snapshot.songs
        .filter(matches)
        .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.title.localeCompare(b.title, locale))
        .map((song) => {
          const tempo = songTempoProgress(song, bestBpm.get(song.id) ?? null);
          return {
            id: song.id, href: `#morceau/${song.id}`, title: song.title, artist: song.artist, cover: song.cover_url,
            info: tempo && song.status === "learning" ? `${tempo.achieved}/${tempo.target}` : te(`songStatus.${song.status}`),
            hasChart: Boolean(snapshot.charts?.[song.id]),
          };
        });

  return (
    <>
      <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">{t("library")}</h1>
      <nav aria-label={t("library")} className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {shelves.map((one) => (
          <a key={one.id} href={`#biblio/${one.id}`} aria-current={one.id === current ? "page" : undefined}
            className={`${PILL} shrink-0 ${one.id === current ? "bg-secondary" : "text-muted-foreground"}`}>
            {one.label}
          </a>
        ))}
      </nav>

      {current === "albums" ? (
        <OfflineAlbums albums={snapshot.albums ?? []} />
      ) : current === "setlists" ? (
        <ul className="mt-4">
          {(snapshot.setlists ?? []).map((setlist) => (
            <li key={setlist.id} className="border-b border-border">
              <a href={`#setlist/${setlist.id}`} className="block py-3 hover:bg-accent/50">
                <p className="font-semibold">{setlist.name}</p>
                <SetlistLine setlist={setlist} />
              </a>
            </li>
          ))}
          {(snapshot.setlists ?? []).length === 0 && <Empty>{t("noSetlists")}</Empty>}
        </ul>
      ) : (
        <>
          <label className="mt-4 flex min-h-[48px] items-center gap-2 rounded-xl border border-input bg-card px-3">
            <Icon name="search" className="h-[18px] w-[18px] text-muted-foreground" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("search")} aria-label={t("search")}
              className="min-w-0 flex-1 bg-transparent text-base outline-none" />
          </label>
          <ul className="mt-2">
            {songs.map((song) => (
              <li key={song.id} className="border-b border-border">
                <a href={song.href} className="flex items-center gap-3 py-2.5 hover:bg-accent/50">
                  <Cover src={song.cover} className="h-12 w-12 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{song.title}</p>
                    <p className="truncate text-sm text-muted-foreground">{song.artist}</p>
                  </div>
                  {song.hasChart && (
                    <>
                      <Icon name="description" className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="sr-only">{t("chart")}</span>
                    </>
                  )}
                  {song.info && <span className="tabular shrink-0 text-xs text-muted-foreground">{song.info}</span>}
                </a>
              </li>
            ))}
          </ul>
          {songs.length === 0 && <Empty>{query ? t("noResult") : t("noSongs")}</Empty>}
        </>
      )}
    </>
  );
}

function SetlistLine({ setlist }: { setlist: OfflineSetlist }) {
  const locale = useOfflineLocale();
  // Une date de concert est un jour pur : aucun fuseau a lui appliquer.
  const day = setlist.concert_date
    ? new Date(`${setlist.concert_date}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : null;
  const line = [setlist.bandName, day].filter(Boolean).join(" · ");
  return line ? <p className="text-sm text-muted-foreground">{line}</p> : null;
}

/** Une setlist : chaque morceau ouvre la fiche du groupe, sinon la mienne. */
export function OfflineSetlistView({ setlist, snapshot, stages }: { setlist: OfflineSetlist; snapshot: OfflineSnapshot; stages: SavedStage[] }) {
  const t = useTranslations("offline.view");
  const bandSongs = new Set((snapshot.bands ?? []).flatMap((band) => band.songs.map((song) => song.id)));
  const mine = new Set(snapshot.songs.map((song) => song.id));
  const byKey = new Map(snapshot.songs.map((song) => [rehearsalSongKey(song.title, song.artist), song.id]));
  const rows = setlist.items.map((item) => ({
    item,
    number: setlist.items.filter((other) => other.item_type !== "section" && other.position <= item.position).length,
  }));
  return (
    <>
      <BackLink href="#biblio/setlists" />
      <h1 className="break-words font-display text-4xl font-extrabold uppercase leading-[0.95]">{setlist.name}</h1>
      <SetlistLine setlist={setlist} />
      {stages.some((stage) => stage.id === setlist.id) && (
        <a href={stageHref(setlist.id)} className={`${PILL} mt-4`}>
          <Icon name="music_note" className="h-4 w-4" />
          {t("stage")}
        </a>
      )}
      <ol className="mt-5 border-t border-border">
        {rows.map(({ item, number }) => {
          if (item.item_type === "section") {
            return <li key={item.id} className="border-b border-border pb-2 pt-5 font-display text-xl font-bold uppercase text-muted-foreground">{item.section_name}</li>;
          }
          const title = item.song_title ?? item.exercise_name ?? "";
          const songId = item.song_id && mine.has(item.song_id) ? item.song_id : byKey.get(rehearsalSongKey(title, item.song_artist));
          const href = item.band_song_id && bandSongs.has(item.band_song_id)
            ? `#repertoire/${item.band_song_id}`
            : item.item_type === "song" && songId ? `#morceau/${songId}` : null;
          const body = (
            <>
              <span className="tabular w-6 shrink-0 text-sm text-muted-foreground">{number}</span>
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{title}</span>
                {item.song_artist && <span className="block text-sm text-muted-foreground">{item.song_artist}</span>}
                {item.notes && <span className="mt-1 block whitespace-pre-wrap text-sm">{item.notes}</span>}
              </span>
              {item.bpm && <span className="tabular shrink-0 text-xs text-muted-foreground">{item.bpm} BPM</span>}
            </>
          );
          return (
            <li key={item.id} className="border-b border-border">
              {href ? <a href={href} className="flex items-baseline gap-2 py-3 hover:bg-accent/50">{body}</a> : <div className="flex items-baseline gap-2 py-3">{body}</div>}
            </li>
          );
        })}
      </ol>
    </>
  );
}
