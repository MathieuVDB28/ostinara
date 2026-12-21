import { createClient as createServiceRoleClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import {
  buildYearRecap,
  type RecapSessionRow,
  type RecapSongRow,
  type YearRecap,
} from "@/lib/year-recap";

/*
 * Les lignes d'un bilan (annee, mois, semaine), lues sous RLS sauf les
 * badges (service role, comme lib/badges/sync.ts), puis comptees par
 * buildYearRecap. Cote serveur seulement.
 */

function getServiceRoleSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service role credentials not configured");
  return createServiceRoleClient(url, key);
}

export interface RecapRange {
  /** Bornes en ISO : de `start` inclus a `end` exclu. */
  start: string;
  end: string;
  /** Premier et dernier jour (YYYY-MM-DD, Paris), pour les concerts. */
  firstDay: string;
  lastDay: string;
  /** L'annee portee par le bilan (celle du premier jour). */
  year: number;
}

type YearRecapReviewRow = {
  album_name: string;
  artist_name: string | null;
  cover_url: string | null;
  rating: number;
  created_at: string;
};

export async function loadRecap(
  userId: string,
  range: RecapRange
): Promise<{ recap: YearRecap; sessions: RecapSessionRow[]; songs: Map<string, RecapSongRow>; profile: { username: string | null; display_name: string | null } | null }> {
  const supabase = await createClient();
  const admin = getServiceRoleSupabase();
  const { start, end, firstDay: yearStartDay, lastDay, year } = range;

  const [sessions, primaryInstrument, profileRes, songsAddedRes, masteredRes, badgesRes, reviewsRes, membersRes, jamsRes, coversRes, challengesRes, friendsRes] =
    await Promise.all([
      fetchAllRows<RecapSessionRow>((from, to) =>
        supabase
          .from("practice_sessions")
          .select("id, session_group_id, practiced_at, duration_minutes, instrument, song_id, bpm_achieved, rehearsal_id")
          .eq("user_id", userId)
          .gte("practiced_at", start)
          .lt("practiced_at", end)
          .order("id")
          .range(from, to)
      ),
      getMyPrimaryInstrument(),
      supabase.from("profiles").select("username, display_name").eq("id", userId).maybeSingle(),
      supabase
        .from("songs")
        .select("title, artist, created_at")
        .eq("user_id", userId)
        .gte("created_at", start)
        .lt("created_at", end)
        .order("created_at")
        .limit(1000),
      supabase
        .from("activities")
        .select("reference_id, metadata, created_at")
        .eq("user_id", userId)
        .eq("type", "song_mastered")
        .gte("created_at", start)
        .lt("created_at", end)
        .order("created_at")
        .limit(1000),
      admin
        .from("user_badges")
        .select("badge_id, level, period")
        .eq("user_id", userId)
        .gte("unlocked_at", start)
        .lt("unlocked_at", end),
      supabase
        .from("album_reviews")
        .select("album_name, artist_name, cover_url, rating, created_at")
        .eq("user_id", userId)
        .gte("created_at", start)
        .lt("created_at", end)
        .limit(2000),
      supabase.from("band_members").select("band_id").eq("user_id", userId),
      supabase
        .from("jam_session_participants")
        .select("session_id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("joined_at", start)
        .lt("joined_at", end),
      supabase
        .from("covers")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("created_at", start)
        .lt("created_at", end),
      supabase
        .from("challenges")
        .select("id", { count: "exact", head: true })
        .eq("winner_id", userId)
        .gte("ends_at", start)
        .lt("ends_at", end),
      supabase
        .from("friendships")
        .select("id", { count: "exact", head: true })
        .eq("status", "accepted")
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
        .gte("updated_at", start)
        .lt("updated_at", end),
    ]);

  // Les morceaux joues, et leur meilleur tempo avant l'annee.
  const songIds = [...new Set(sessions.map((s) => s.song_id).filter((id): id is string => !!id))];
  const rehearsalIds = [...new Set(sessions.map((s) => s.rehearsal_id).filter((id): id is string => !!id))];
  const bandIds = (membersRes.data ?? []).map((m) => m.band_id as string);

  const [songRows, beforeRows, rehearsalsRes, concertsRes] = await Promise.all([
    songIds.length
      ? fetchAllRows<RecapSongRow>((from, to) =>
          supabase
            .from("songs")
            .select("id, title, artist, album, cover_url, target_bpm, tab_bpm, spotify_bpm")
            .in("id", songIds)
            .order("id")
            .range(from, to)
        )
      : Promise.resolve([] as RecapSongRow[]),
    songIds.length
      ? fetchAllRows<{ id: string; song_id: string; instrument: RecapSessionRow["instrument"]; bpm_achieved: number }>((from, to) =>
          supabase
            .from("practice_sessions")
            .select("id, song_id, instrument, bpm_achieved")
            .eq("user_id", userId)
            .in("song_id", songIds)
            .lt("practiced_at", start)
            .not("bpm_achieved", "is", null)
            .order("id")
            .range(from, to)
        )
      : Promise.resolve([]),
    rehearsalIds.length
      ? supabase.from("rehearsals").select("id, band:bands(name)").in("id", rehearsalIds)
      : Promise.resolve({ data: [] as { id: string; band: { name: string } | { name: string }[] | null }[] }),
    bandIds.length
      ? supabase
          .from("setlists")
          .select("concert_date, venue, city, band:bands(name)")
          .in("band_id", bandIds)
          .gte("concert_date", yearStartDay)
          .lte("concert_date", lastDay)
      : Promise.resolve({ data: [] as { concert_date: string; venue: string | null; city: string | null; band: { name: string } | { name: string }[] | null }[] }),
  ]);

  const bandNameOf = (band: { name: string } | { name: string }[] | null | undefined) =>
    (Array.isArray(band) ? band[0]?.name : band?.name) ?? null;

  const bestBefore = new Map<string, number>();
  for (const row of beforeRows) {
    const key = `${row.song_id}:${row.instrument ?? primaryInstrument}`;
    bestBefore.set(key, Math.max(bestBefore.get(key) ?? 0, row.bpm_achieved));
  }

  const recap = buildYearRecap({
    year,
    primaryInstrument,
    sessions,
    bestBefore,
    songs: new Map(songRows.map((s) => [s.id, s])),
    songsAdded: (songsAddedRes.data ?? []).map((s) => ({ title: s.title as string, artist: (s.artist as string | null) ?? null })),
    mastered: (masteredRes.data ?? []).map((a) => {
      const meta = (a.metadata ?? {}) as { title?: string; artist?: string | null; cover_url?: string | null };
      return { songId: (a.reference_id as string | null) ?? null, title: meta.title ?? "", artist: meta.artist ?? null, cover_url: meta.cover_url ?? null };
    }).filter((m) => m.title),
    badges: (badgesRes.data ?? []) as { badge_id: string; level: number; period: string }[],
    reviews: (reviewsRes.data ?? []) as YearRecapReviewRow[],
    rehearsalBands: new Map((rehearsalsRes.data ?? []).map((r) => [r.id as string, bandNameOf(r.band)])),
    concerts: (concertsRes.data ?? []).map((c) => ({
      date: c.concert_date as string,
      band: bandNameOf(c.band),
      venue: (c.venue as string | null) ?? null,
      city: (c.city as string | null) ?? null,
    })),
    jams: jamsRes.count ?? 0,
    covers: coversRes.count ?? 0,
    challengesWon: challengesRes.count ?? 0,
    friendsAdded: friendsRes.count ?? 0,
  });

  return {
    recap,
    sessions,
    songs: new Map(songRows.map((s) => [s.id, s])),
    profile: (profileRes.data as { username: string | null; display_name: string | null } | null) ?? null,
  };
}
