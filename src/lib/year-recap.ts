/**
 * Le bilan de l'annee (« Ton annee en musique »), en nombres.
 *
 * Ce module ne lit pas la base : la Server Action (lib/actions/year-recap.ts)
 * lui passe les lignes de l'annee, il en tire les chiffres des stories, de
 * l'image a partager et de l'activite du feed. Importable cote client
 * comme cote serveur.
 *
 * L'annee se compte a l'heure de Paris, comme la serie (lib/streak.ts).
 */

import { BADGES_BY_ID } from "@/lib/badges/catalog";
import { STREAK_MAX_GAP, dayNumber, parisDay } from "@/lib/streak";
import type { Instrument } from "@/types";

/** L'annee dont le bilan est propose en ce moment. */
export const RECAP_YEAR = 2026;

/** Sous ce nombre de sessions dans l'annee, le bilan tient en trois ecrans. */
export const RECAP_MIN_SESSIONS = 3;

/** Le bilan s'ouvre le 28 decembre, a l'heure de Paris. */
export function recapOpensOn(year: number): string {
  return `${year}-12-28`;
}

/** Jusqu'a cette date, l'encart de l'accueil le propose ; ensuite, il reste dans le Profil. */
export function recapFeaturedUntil(year: number): string {
  return `${year + 1}-01-31`;
}

export type RecapPhase = "before" | "featured" | "archived";

export function recapPhase(year: number, today: string = parisDay()): RecapPhase {
  if (today < recapOpensOn(year)) return "before";
  if (today <= recapFeaturedUntil(year)) return "featured";
  return "archived";
}

/** Les bornes de l'annee en ISO, minuit a Paris (toujours UTC+1 en janvier). */
export function recapYearBounds(year: number): { start: string; end: string } {
  return {
    start: new Date(`${year}-01-01T00:00:00+01:00`).toISOString(),
    end: new Date(`${year + 1}-01-01T00:00:00+01:00`).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Entrees

export interface RecapSessionRow {
  id: string;
  session_group_id: string | null;
  practiced_at: string;
  duration_minutes: number;
  instrument: Instrument | null;
  song_id: string | null;
  bpm_achieved: number | null;
  rehearsal_id: string | null;
}

export interface RecapSongRow {
  id: string;
  title: string;
  artist: string | null;
  album: string | null;
  cover_url: string | null;
  target_bpm: number | null;
  tab_bpm: number | null;
  spotify_bpm: number | null;
}

export interface RecapInput {
  year: number;
  primaryInstrument: Instrument;
  sessions: RecapSessionRow[];
  /** Meilleur tempo avant l'annee, par `songId:instrument`. */
  bestBefore: Map<string, number>;
  songs: Map<string, RecapSongRow>;
  /** Morceaux ajoutes dans l'annee, du plus ancien au plus recent. */
  songsAdded: { title: string; artist: string | null }[];
  /** Activites song_mastered de l'annee, une par morceau et instrument. */
  mastered: { songId: string | null; title: string; artist: string | null; cover_url: string | null }[];
  badges: { badge_id: string; level: number; period: string }[];
  reviews: { album_name: string; artist_name: string | null; cover_url: string | null; rating: number; created_at: string }[];
  /** Nom du groupe de chaque repete ou j'etais (sessions confirmees). */
  rehearsalBands: Map<string, string | null>;
  concerts: { date: string; band: string | null; venue: string | null; city: string | null }[];
  jams: number;
  covers: number;
  challengesWon: number;
  friendsAdded: number;
}

// ---------------------------------------------------------------------------
// Sortie

export interface YearRecap {
  year: number;
  /** Moins de RECAP_MIN_SESSIONS sessions : la version courte. */
  short: boolean;
  practice: {
    minutes: number;
    sessions: number;
    days: number;
    longestStreak: { days: number; from: string; to: string } | null;
    /** Minutes jouees par mois, janvier a decembre. */
    months: number[];
    bestMonth: number | null;
    instruments: { instrument: Instrument; minutes: number }[];
  };
  progress: {
    bpmGained: number;
    best: { title: string; artist: string | null; instrument: Instrument; from: number; to: number } | null;
  };
  mastered: { count: number; songs: { title: string; artist: string | null; cover_url: string | null }[] };
  songOfYear: {
    title: string;
    artist: string | null;
    album: string | null;
    cover_url: string | null;
    minutes: number;
    sessions: number;
    record: { bpm: number; date: string } | null;
    /** BPM qui manquent encore pour le tempo vise, s'il est connu et pas atteint. */
    toTarget: number | null;
  } | null;
  badges: {
    /** Niveaux et badges recurrents debloques dans l'annee. */
    count: number;
    /** Le meilleur niveau de chaque badge a paliers, puis les recurrents (×n). */
    list: { badge_id: string; level: number; times: number }[];
  };
  listening: {
    count: number;
    average: number | null;
    topArtist: { name: string; count: number } | null;
    favorite: { album: string; artist: string | null; cover_url: string | null; rating: number } | null;
  };
  band: {
    name: string | null;
    rehearsals: number;
    concerts: number;
    jams: number;
    firstConcert: { date: string; venue: string | null; city: string | null } | null;
  };
  community: { covers: number; challengesWon: number; friendsAdded: number };
  songsAdded: number;
  firstSong: { title: string; artist: string | null } | null;
}

/** Les ecrans des stories, dans l'ordre ; un ecran sans matiere est saute. */
export type RecapScreen =
  | "intro" | "time" | "streak" | "instruments" | "progress" | "mastered"
  | "song" | "goals" | "badges" | "listening" | "band" | "end"
  | "shortTime" | "shortEnd";

export function recapScreens(recap: YearRecap, goalCount = 0): RecapScreen[] {
  if (recap.short) return ["intro", "shortTime", "shortEnd"];
  const screens: RecapScreen[] = ["intro", "time"];
  if ((recap.practice.longestStreak?.days ?? 0) >= 2) screens.push("streak");
  if (recap.practice.instruments.length > 1) screens.push("instruments");
  if (recap.progress.bpmGained > 0) screens.push("progress");
  if (recap.mastered.count > 0) screens.push("mastered");
  if (recap.songOfYear) screens.push("song");
  if (goalCount > 0) screens.push("goals");
  if (recap.badges.count > 0) screens.push("badges");
  if (recap.listening.count > 0) screens.push("listening");
  const { band, community } = recap;
  if (band.rehearsals + band.concerts + band.jams + community.covers + community.challengesWon + community.friendsAdded > 0) {
    screens.push("band");
  }
  screens.push("end");
  return screens;
}

/** Les quatre grands chiffres du recap final et de l'image : ceux qui ne valent pas zero. */
export type RecapHighlight = "played" | "bpm" | "mastered" | "streak" | "sessions" | "days";

export function recapHighlights(recap: YearRecap): { kind: RecapHighlight; value: number }[] {
  const candidates: { kind: RecapHighlight; value: number }[] = [
    { kind: "played", value: recap.practice.minutes },
    { kind: "bpm", value: recap.progress.bpmGained },
    { kind: "mastered", value: recap.mastered.count },
    { kind: "streak", value: (recap.practice.longestStreak?.days ?? 0) >= 2 ? recap.practice.longestStreak!.days : 0 },
    { kind: "sessions", value: recap.practice.sessions },
    { kind: "days", value: recap.practice.days },
  ];
  return candidates.filter((c) => c.value > 0).slice(0, 4);
}

// ---------------------------------------------------------------------------
// Calcul

const sessionKey = (s: Pick<RecapSessionRow, "id" | "session_group_id">) => s.session_group_id ?? s.id;

function mostFrequent<T>(values: T[]): { value: T; count: number } | null {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: { value: T; count: number } | null = null;
  for (const [value, count] of counts) {
    if (!best || count > best.count) best = { value, count };
  }
  return best;
}

/**
 * La plus longue serie de l'annee, avec ses dates. Meme regle que
 * computeStreak : un jour manque ne la casse pas, deux la cassent.
 */
export function longestStreakWithDates(days: string[]): { days: number; from: string; to: string } | null {
  const sorted = [...new Set(days)].sort();
  if (sorted.length === 0) return null;
  let best = { days: 1, from: sorted[0], to: sorted[0] };
  let run = 1;
  let runStart = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (dayNumber(sorted[i]) - dayNumber(sorted[i - 1]) <= STREAK_MAX_GAP) {
      run += 1;
    } else {
      run = 1;
      runStart = sorted[i];
    }
    if (run > best.days) best = { days: run, from: runStart, to: sorted[i] };
  }
  return best;
}

function songTarget(song: RecapSongRow): number | null {
  if (song.target_bpm) return song.target_bpm;
  if (song.tab_bpm) return song.tab_bpm;
  if (song.spotify_bpm) return Math.round(song.spotify_bpm);
  return null;
}

/**
 * Les BPM gagnes sur une periode : pour chaque morceau et instrument, le
 * meilleur tempo de la periode contre le meilleur d'avant (a defaut, le
 * premier de la periode). Sert au bilan de l'annee et a l'accueil (le mois).
 */
export function computeBpmGains(
  sessions: Pick<RecapSessionRow, "song_id" | "bpm_achieved" | "instrument" | "practiced_at">[],
  bestBefore: Map<string, number>,
  primaryInstrument: Instrument
): { total: number; best: { songId: string; instrument: Instrument; from: number; to: number } | null } {
  const byPart = new Map<string, typeof sessions>();
  for (const s of sessions) {
    if (!s.song_id || !s.bpm_achieved) continue;
    const key = `${s.song_id}:${s.instrument ?? primaryInstrument}`;
    byPart.set(key, [...(byPart.get(key) ?? []), s]);
  }
  let total = 0;
  let best: { songId: string; instrument: Instrument; from: number; to: number } | null = null;
  for (const [key, rows] of byPart) {
    const ordered = [...rows].sort((a, b) => a.practiced_at.localeCompare(b.practiced_at));
    const top = Math.max(...ordered.map((r) => r.bpm_achieved!));
    const from = bestBefore.get(key) ?? ordered[0].bpm_achieved!;
    const gain = top - from;
    if (gain <= 0) continue;
    total += gain;
    if (!best || gain > best.to - best.from) {
      best = { songId: ordered[0].song_id!, instrument: ordered[0].instrument ?? primaryInstrument, from, to: top };
    }
  }
  return { total, best };
}

export function buildYearRecap(input: RecapInput): YearRecap {
  const { sessions, songs, primaryInstrument } = input;
  const instrumentOf = (s: RecapSessionRow) => s.instrument ?? primaryInstrument;

  // Pratique
  const minutes = sessions.reduce((sum, s) => sum + s.duration_minutes, 0);
  const sessionCount = new Set(sessions.map(sessionKey)).size;
  const dayList = sessions.map((s) => parisDay(s.practiced_at));
  const months = Array.from({ length: 12 }, () => 0);
  for (const s of sessions) {
    months[Number(parisDay(s.practiced_at).slice(5, 7)) - 1] += s.duration_minutes;
  }
  const maxMonth = Math.max(...months);
  const byInstrument = new Map<Instrument, number>();
  for (const s of sessions) {
    byInstrument.set(instrumentOf(s), (byInstrument.get(instrumentOf(s)) ?? 0) + s.duration_minutes);
  }
  const instruments = [...byInstrument]
    .map(([instrument, m]) => ({ instrument, minutes: m }))
    .filter((i) => i.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);

  // Progression au tempo : par morceau et instrument (computeBpmGains).
  const gains = computeBpmGains(sessions, input.bestBefore, primaryInstrument);
  const bpmGained = gains.total;
  let best: YearRecap["progress"]["best"] = null;
  if (gains.best) {
    const song = songs.get(gains.best.songId);
    if (song) best = { title: song.title, artist: song.artist, instrument: gains.best.instrument, from: gains.best.from, to: gains.best.to };
  }

  // Morceaux maitrises : un par morceau, quel que soit l'instrument.
  const seenMastered = new Set<string>();
  const masteredSongs: YearRecap["mastered"]["songs"] = [];
  for (const m of input.mastered) {
    const key = m.songId ?? `${m.title}|${m.artist ?? ""}`;
    if (seenMastered.has(key)) continue;
    seenMastered.add(key);
    masteredSongs.push({ title: m.title, artist: m.artist, cover_url: m.cover_url });
  }

  // Le morceau de l'annee : le plus de minutes.
  const minutesBySong = new Map<string, number>();
  for (const s of sessions) {
    if (s.song_id) minutesBySong.set(s.song_id, (minutesBySong.get(s.song_id) ?? 0) + s.duration_minutes);
  }
  let songOfYear: YearRecap["songOfYear"] = null;
  const topSong = [...minutesBySong].sort((a, b) => b[1] - a[1])[0];
  const topRow = topSong ? songs.get(topSong[0]) : undefined;
  if (topSong && topRow && topSong[1] > 0) {
    const rows = sessions.filter((s) => s.song_id === topSong[0]);
    const withBpm = rows.filter((r) => r.bpm_achieved);
    const record = withBpm.length
      ? withBpm.reduce((a, b) => (b.bpm_achieved! > a.bpm_achieved! || (b.bpm_achieved === a.bpm_achieved && b.practiced_at < a.practiced_at) ? b : a))
      : null;
    const target = songTarget(topRow);
    songOfYear = {
      title: topRow.title,
      artist: topRow.artist,
      album: topRow.album,
      cover_url: topRow.cover_url,
      minutes: topSong[1],
      sessions: new Set(rows.map(sessionKey)).size,
      record: record ? { bpm: record.bpm_achieved!, date: parisDay(record.practiced_at) } : null,
      toTarget: target && record && record.bpm_achieved! < target ? target - record.bpm_achieved! : null,
    };
  }

  // Badges : le meilleur niveau de chaque badge a paliers, les recurrents comptes.
  const tiered = new Map<string, number>();
  const recurring = new Map<string, number>();
  for (const b of input.badges) {
    const def = BADGES_BY_ID[b.badge_id];
    if (!def) continue;
    if (def.kind === "tiered") tiered.set(b.badge_id, Math.max(tiered.get(b.badge_id) ?? 0, b.level));
    else recurring.set(b.badge_id, (recurring.get(b.badge_id) ?? 0) + 1);
  }
  const badgeList = [
    ...[...tiered].map(([badge_id, level]) => ({ badge_id, level, times: 1 })).sort((a, b) => b.level - a.level),
    ...[...recurring].map(([badge_id, times]) => ({ badge_id, level: 1, times })).sort((a, b) => b.times - a.times),
  ];

  // Ecoute
  const reviews = input.reviews;
  const average = reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null;
  const top = mostFrequent(reviews.map((r) => r.artist_name).filter((a): a is string => !!a));
  const favoriteRow = reviews.length
    ? reviews.reduce((a, b) => (b.rating > a.rating || (b.rating === a.rating && b.created_at > a.created_at) ? b : a))
    : null;

  // Groupe
  const rehearsalIds = new Set(sessions.map((s) => s.rehearsal_id).filter((id): id is string => !!id));
  const bandName =
    mostFrequent([...rehearsalIds].map((id) => input.rehearsalBands.get(id) ?? null).filter((n): n is string => !!n))?.value ??
    mostFrequent(input.concerts.map((c) => c.band).filter((n): n is string => !!n))?.value ??
    null;
  const concerts = [...input.concerts].sort((a, b) => a.date.localeCompare(b.date));

  return {
    year: input.year,
    short: sessionCount < RECAP_MIN_SESSIONS,
    practice: {
      minutes,
      sessions: sessionCount,
      days: new Set(dayList).size,
      longestStreak: longestStreakWithDates(dayList),
      months,
      bestMonth: maxMonth > 0 ? months.indexOf(maxMonth) : null,
      instruments,
    },
    progress: { bpmGained, best },
    mastered: { count: masteredSongs.length, songs: masteredSongs.slice(0, 9) },
    songOfYear,
    badges: { count: input.badges.filter((b) => BADGES_BY_ID[b.badge_id]).length, list: badgeList.slice(0, 6) },
    listening: {
      count: reviews.length,
      average,
      topArtist: top && top.count > 1 ? { name: top.value, count: top.count } : null,
      favorite: favoriteRow
        ? { album: favoriteRow.album_name, artist: favoriteRow.artist_name, cover_url: favoriteRow.cover_url, rating: favoriteRow.rating }
        : null,
    },
    band: {
      name: bandName,
      rehearsals: rehearsalIds.size,
      concerts: concerts.length,
      jams: input.jams,
      firstConcert: concerts[0] ? { date: concerts[0].date, venue: concerts[0].venue, city: concerts[0].city } : null,
    },
    community: { covers: input.covers, challengesWon: input.challengesWon, friendsAdded: input.friendsAdded },
    songsAdded: input.songsAdded.length,
    firstSong: input.songsAdded[0] ?? null,
  };
}

/** Ce que garde l'activite `year_recap` : de quoi dessiner la carte du feed. */
export interface YearRecapActivityMetadata {
  year: number;
  minutes: number;
  sessions: number;
  bpm_gained: number;
  mastered: number;
  longest_streak: number;
  song_title: string | null;
  song_artist: string | null;
  album: string | null;
  album_artist: string | null;
  instrument: Instrument | null;
}

export function recapActivityMetadata(recap: YearRecap): YearRecapActivityMetadata {
  return {
    year: recap.year,
    minutes: recap.practice.minutes,
    sessions: recap.practice.sessions,
    bpm_gained: recap.progress.bpmGained,
    mastered: recap.mastered.count,
    longest_streak: recap.practice.longestStreak?.days ?? 0,
    song_title: recap.songOfYear?.title ?? null,
    song_artist: recap.songOfYear?.artist ?? null,
    album: recap.listening.favorite?.album ?? null,
    album_artist: recap.listening.favorite?.artist ?? null,
    instrument: recap.practice.instruments[0]?.instrument ?? null,
  };
}
