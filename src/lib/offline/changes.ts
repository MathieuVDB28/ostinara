import type { AlbumReview, Instrument, OfflineAlbum, OfflineSnapshot, RehearsalRsvpStatus, Song, SongStatus } from "@/types";

/**
 * Une modification faite sans reseau.
 *
 * Les textes portent `base`, celui qu'on avait sous les yeux : s'il a change
 * en ligne entre-temps, c'est au musicien de choisir. Le reste (statut, coche,
 * presence, note en etoiles) : la derniere action gagne.
 */
export type OfflineChange =
  | { kind: "song_status"; songId: string; instrument: Instrument; status: SongStatus }
  | { kind: "song_target"; songId: string; bpm: number }
  | { kind: "song_notes"; songId: string; text: string; base: string }
  | { kind: "chart"; songId: string; text: string; base: string }
  | { kind: "transpose"; target: { songId: string } | { bandSongId: string }; steps: number }
  | { kind: "band_note"; bandSongId: string; text: string; base: string }
  | { kind: "task"; taskId: string; done: boolean }
  /** `date` : celle affichee. Une repete deplacee redemande sa reponse a chacun. */
  | { kind: "rsvp"; rehearsalId: string; date: string; status: RehearsalRsvpStatus }
  | { kind: "album"; album: OfflineAlbum; rating: number; text: string; base: string };

export interface QueuedChange {
  /** Une seule modification par chose : la suivante remplace la precedente. */
  key: string;
  userId: string;
  /** Ce qui est modifie, pour en parler : le titre du morceau, de l'album… */
  label: string;
  changedAt: number;
  attempts: number;
  /** Deja partie une fois : le serveur l'a peut-etre, meme sans reponse. */
  sent?: boolean;
  change: OfflineChange;
  /** Le texte en ligne, quand il a change de son cote : au musicien de choisir. */
  theirs?: string;
  /** Refusee : pourquoi, dans la langue de l'app. */
  error?: string;
}

/** Ce que rend l'envoi d'une modification. */
export type ChangeResult =
  | { status: "done" }
  | { status: "conflict"; theirs: string }
  /** `final` : reessayer ne changera rien (limite du plan, repete deplacee…). */
  | { status: "refused"; error: string; final: boolean };

export function changeKey(change: OfflineChange): string {
  switch (change.kind) {
    case "song_status":
      return `song_status:${change.songId}:${change.instrument}`;
    case "transpose":
      return `transpose:${"songId" in change.target ? change.target.songId : change.target.bandSongId}`;
    case "band_note":
      return `band_note:${change.bandSongId}`;
    case "task":
      return `task:${change.taskId}`;
    case "rsvp":
      return `rsvp:${change.rehearsalId}`;
    case "album":
      return `album:${change.album.id}`;
    default:
      return `${change.kind}:${change.songId}`;
  }
}

/** Deux textes egaux a la mise en forme pres (fins de ligne, blancs de fin). */
export function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  const clean = (value: string | null | undefined) => (value ?? "").replace(/\r\n?/g, "\n").trim();
  return clean(a) === clean(b);
}

/**
 * Une modification sur une autre deja en attente : le texte d'origine reste
 * celui de la premiere, sinon la seconde cacherait un conflit.
 */
export function mergeChange(previous: OfflineChange | undefined, next: OfflineChange): OfflineChange {
  return previous && "base" in previous && "base" in next ? { ...next, base: previous.base } : next;
}

/** Revient a ce que dit la copie : rien a envoyer. */
export function isNoop(snapshot: OfflineSnapshot, change: OfflineChange): boolean {
  const song = "songId" in change ? snapshot.songs.find((one) => one.id === change.songId) : undefined;
  switch (change.kind) {
    case "song_status":
      return song?.parts?.find((part) => part.instrument === change.instrument)?.status === change.status;
    case "song_target":
      return song?.target_bpm === change.bpm;
    case "transpose": {
      const { target } = change;
      const chart = "songId" in target
        ? snapshot.charts?.[target.songId]
        : snapshot.bands?.flatMap((band) => band.songs).find((one) => one.id === target.bandSongId)?.chart;
      return chart?.transpose === change.steps;
    }
    case "task":
      return !change.done;
    case "rsvp":
      return snapshot.rsvp?.[change.rehearsalId] === change.status;
    case "album":
      return snapshot.albums?.find((one) => one.id === change.album.id)?.rating === change.rating && sameText(change.text, change.base);
    default:
      return sameText(change.text, change.base);
  }
}

const STATUS_RANK: Record<SongStatus, number> = { want_to_learn: 0, learning: 1, mastered: 2 };

function withStatus(song: Song, instrument: Instrument, status: SongStatus): Song {
  const others = (song.parts ?? []).filter((part) => part.instrument !== instrument);
  const mine = song.parts?.find((part) => part.instrument === instrument);
  const parts = [...others, { progress_percent: 0, ...mine, instrument, status }];
  // La synthese du morceau, comme en base : la meilleure des parties.
  const best = parts.reduce((top, part) => (STATUS_RANK[part.status] > STATUS_RANK[top] ? part.status : top), parts[0].status);
  return { ...song, parts, status: best };
}

/** La copie telle qu'elle sera une fois les modifications envoyees. */
export function applyChanges(snapshot: OfflineSnapshot, queue: QueuedChange[]): OfflineSnapshot {
  let next = snapshot;
  const song = (id: string, patch: (song: Song) => Song) => {
    next = { ...next, songs: next.songs.map((one) => (one.id === id ? patch(one) : one)) };
  };
  const bandSong = (id: string, patch: (song: NonNullable<OfflineSnapshot["bands"]>[number]["songs"][number]) => typeof song) => {
    next = {
      ...next,
      bands: next.bands?.map((band) => ({ ...band, songs: band.songs.map((one) => (one.id === id ? patch(one) : one)) })),
    };
  };

  for (const { change } of [...queue].sort((a, b) => a.changedAt - b.changedAt)) {
    switch (change.kind) {
      case "song_status":
        song(change.songId, (one) => withStatus(one, change.instrument, change.status));
        break;
      case "song_target":
        song(change.songId, (one) => ({ ...one, target_bpm: change.bpm }));
        break;
      case "song_notes":
        song(change.songId, (one) => ({ ...one, notes: change.text }));
        break;
      case "chart": {
        const charts = { ...next.charts };
        if (change.text.trim()) charts[change.songId] = { transpose: charts[change.songId]?.transpose ?? 0, content: change.text };
        else delete charts[change.songId];
        next = { ...next, charts };
        break;
      }
      case "transpose": {
        const { target, steps } = change;
        if ("bandSongId" in target) {
          bandSong(target.bandSongId, (one) => (one.chart ? { ...one, chart: { ...one.chart, transpose: steps } } : one));
        } else if (next.charts?.[target.songId]) {
          next = { ...next, charts: { ...next.charts, [target.songId]: { ...next.charts[target.songId], transpose: steps } } };
        }
        break;
      }
      case "band_note":
        bandSong(change.bandSongId, (one) => ({ ...one, myNote: change.text.trim() || null }));
        break;
      case "task":
        next = { ...next, tasks: next.tasks?.map((one) => (one.id === change.taskId ? { ...one, done: change.done } : one)) };
        break;
      case "rsvp":
        next = { ...next, rsvp: { ...next.rsvp, [change.rehearsalId]: change.status } };
        break;
      case "album":
        next = {
          ...next,
          albums: next.albums?.map((one) => (one.id === change.album.id ? { ...one, rating: change.rating, review: change.text || null } : one)),
        };
        break;
    }
  }
  return next;
}

/** Mes albums notes, puis ceux a ecouter, sans repeter ceux qui sont deja notes. */
export function offlineAlbums(
  reviews: Pick<AlbumReview, "id" | "album_name" | "artist_name" | "cover_url" | "deezer_id" | "release_date" | "total_tracks" | "rating" | "review">[],
  wishlist: Omit<OfflineAlbum, "reviewId" | "rating" | "review">[]
): OfflineAlbum[] {
  const nameOf = (album: { album_name: string; artist_name: string }) => `${album.album_name}|${album.artist_name}`.toLowerCase();
  const ids = new Set(reviews.map((one) => one.deezer_id).filter(Boolean));
  const names = new Set(reviews.map(nameOf));
  return [
    ...reviews.map((one) => ({ ...one, reviewId: one.id, review: one.review ?? null })),
    ...wishlist
      .filter((one) => !(one.deezer_id && ids.has(one.deezer_id)) && !names.has(nameOf(one)))
      .map((one) => ({ ...one, reviewId: null, rating: null, review: null })),
  ];
}
