"use server";

import { revalidatePath } from "next/cache";
import { createClient as createServiceRoleClient } from "@supabase/supabase-js";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import { getMyStaffRole } from "@/lib/actions/staff";
import { tErr } from "@/i18n/server";
import { parisDay } from "@/lib/streak";
import {
  RECAP_YEAR,
  buildYearRecap,
  recapActivityMetadata,
  recapPhase,
  recapYearBounds,
  type RecapPhase,
  type RecapSessionRow,
  type RecapSongRow,
  type YearRecap,
} from "@/lib/year-recap";

function getServiceRoleSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service role credentials not configured");
  return createServiceRoleClient(url, key);
}

export interface YearRecapAccess {
  year: number;
  phase: RecapPhase;
  /** Ouvert pour tous a partir du 28 decembre ; avant, pour l'equipe seulement. */
  canOpen: boolean;
  /** L'encart de l'accueil : ouvert, dans la periode mise en avant, pas encore vu. */
  showBanner: boolean;
}

/** Ou en est le bilan pour la personne connectee. */
export async function getYearRecapAccess(year: number = RECAP_YEAR): Promise<YearRecapAccess | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  const phase = recapPhase(year);
  // Avant l'ouverture : l'equipe, pour verifier en prod, et le poste de dev.
  const early =
    phase === "before" && (process.env.NODE_ENV === "development" || (await getMyStaffRole()) !== null);
  const canOpen = phase !== "before" || early;
  if (!canOpen || phase === "archived") return { year, phase, canOpen, showBanner: false };

  const supabase = await createClient();
  const { data } = await supabase
    .from("profile_private")
    .select("recap_seen_year")
    .eq("user_id", user.id)
    .maybeSingle();
  const seen = (data?.recap_seen_year ?? 0) >= year;
  return { year, phase, canOpen, showBanner: !seen };
}

export interface YearRecapResult {
  recap: YearRecap;
  displayName: string;
  username: string | null;
  /** L'activite du feed existe deja. */
  shared: boolean;
}

/**
 * Le bilan de l'annee de la personne connectee, lu sous RLS (sauf ses
 * badges, lus avec le service role comme le fait lib/badges/sync.ts).
 * `null` si le bilan n'est pas encore ouvert pour elle.
 */
export async function getYearRecap(year: number = RECAP_YEAR): Promise<YearRecapResult | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const access = await getYearRecapAccess(year);
  if (!access?.canOpen) return null;

  const supabase = await createClient();
  const admin = getServiceRoleSupabase();
  const { start, end } = recapYearBounds(year);
  const yearStartDay = `${year}-01-01`;
  const lastDay = [`${year}-12-31`, parisDay()].sort()[0];

  const [sessions, primaryInstrument, profileRes, songsAddedRes, masteredRes, badgesRes, reviewsRes, membersRes, jamsRes, coversRes, challengesRes, friendsRes, sharedRes] =
    await Promise.all([
      fetchAllRows<RecapSessionRow>((from, to) =>
        supabase
          .from("practice_sessions")
          .select("id, session_group_id, practiced_at, duration_minutes, instrument, song_id, bpm_achieved, rehearsal_id")
          .eq("user_id", user.id)
          .gte("practiced_at", start)
          .lt("practiced_at", end)
          .order("id")
          .range(from, to)
      ),
      getMyPrimaryInstrument(),
      supabase.from("profiles").select("username, display_name").eq("id", user.id).maybeSingle(),
      supabase
        .from("songs")
        .select("title, artist, created_at")
        .eq("user_id", user.id)
        .gte("created_at", start)
        .lt("created_at", end)
        .order("created_at")
        .limit(1000),
      supabase
        .from("activities")
        .select("reference_id, metadata, created_at")
        .eq("user_id", user.id)
        .eq("type", "song_mastered")
        .gte("created_at", start)
        .lt("created_at", end)
        .order("created_at")
        .limit(1000),
      admin
        .from("user_badges")
        .select("badge_id, level, period")
        .eq("user_id", user.id)
        .gte("unlocked_at", start)
        .lt("unlocked_at", end),
      supabase
        .from("album_reviews")
        .select("album_name, artist_name, cover_url, rating, created_at")
        .eq("user_id", user.id)
        .gte("created_at", start)
        .lt("created_at", end)
        .limit(2000),
      supabase.from("band_members").select("band_id").eq("user_id", user.id),
      supabase
        .from("jam_session_participants")
        .select("session_id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gte("joined_at", start)
        .lt("joined_at", end),
      supabase
        .from("covers")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gte("created_at", start)
        .lt("created_at", end),
      supabase
        .from("challenges")
        .select("id", { count: "exact", head: true })
        .eq("winner_id", user.id)
        .gte("ends_at", start)
        .lt("ends_at", end),
      supabase
        .from("friendships")
        .select("id", { count: "exact", head: true })
        .eq("status", "accepted")
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
        .gte("updated_at", start)
        .lt("updated_at", end),
      supabase
        .from("activities")
        .select("id")
        .eq("user_id", user.id)
        .eq("type", "year_recap")
        .eq("metadata->>year", String(year))
        .limit(1),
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
            .eq("user_id", user.id)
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

  const profile = profileRes.data;
  return {
    recap,
    displayName: profile?.display_name || profile?.username || "",
    username: profile?.username ?? null,
    shared: (sharedRes.data ?? []).length > 0,
  };
}

type YearRecapReviewRow = {
  album_name: string;
  artist_name: string | null;
  cover_url: string | null;
  rating: number;
  created_at: string;
};

/** Le bilan a ete ouvert : l'encart de l'accueil s'efface. */
export async function markYearRecapSeen(year: number = RECAP_YEAR): Promise<{ success: boolean }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false };
  const admin = getServiceRoleSupabase();
  const { error } = await admin
    .from("profile_private")
    .update({ recap_seen_year: year })
    .eq("user_id", user.id)
    .or(`recap_seen_year.is.null,recap_seen_year.lt.${year}`);
  if (error) {
    console.error("[year-recap] seen:", error);
    return { success: false };
  }
  revalidatePath("/accueil");
  return { success: true };
}

/**
 * Publier le bilan dans le feed des amis, ou le retirer. Sans push : on ne
 * reveille pas ses amis pour un bilan.
 */
export async function setYearRecapShared(
  shared: boolean,
  year: number = RECAP_YEAR
): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from("activities")
    .select("id")
    .eq("user_id", user.id)
    .eq("type", "year_recap")
    .eq("metadata->>year", String(year));
  if (readError) {
    console.error("[year-recap] share read:", readError);
    return { success: false, error: await tErr("activityCreateFailed") };
  }

  if (!shared) {
    if (existing?.length) {
      const { error } = await supabase.from("activities").delete().in("id", existing.map((a) => a.id));
      if (error) {
        console.error("[year-recap] unshare:", error);
        return { success: false, error: await tErr("activityCreateFailed") };
      }
    }
    revalidatePath("/feed");
    return { success: true };
  }

  if (existing?.length) return { success: true };

  const result = await getYearRecap(year);
  if (!result) return { success: false, error: await tErr("activityCreateFailed") };

  const { error } = await supabase.from("activities").insert({
    user_id: user.id,
    type: "year_recap",
    reference_id: null,
    metadata: recapActivityMetadata(result.recap),
  });
  if (error) {
    console.error("[year-recap] share:", error);
    return { success: false, error: await tErr("activityCreateFailed") };
  }
  revalidatePath("/feed");
  return { success: true };
}
