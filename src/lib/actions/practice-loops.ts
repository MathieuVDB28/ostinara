"use server";

import { tErr } from "@/i18n/server";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getSongTakes } from "@/lib/actions/pro";
import { clampSpeed, toPassage } from "@/lib/practice-loop";
import { signBandRecordingMedia } from "@/lib/storage/band-recording-media";
import { signCoverMedia } from "@/lib/storage/cover-media";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { limitReached } from "@/lib/usage-server";
import type { UsageFeature } from "@/lib/usage-features";
import type { PracticeSource, SongLoop } from "@/types";

const SOURCE_PATTERN = /^(file|(take|cover|recording):[0-9a-f-]{36})$/;

/**
 * Ce qu'on peut travailler sur un morceau en plus de son propre fichier : ses
 * prises, ses covers, et les enregistrements de ses groupes relies a la fiche
 * de ce morceau dans leur repertoire. Tout est lu sous RLS, puis signe.
 */
export async function getPracticeSetup(
  songId: string
): Promise<{ userId: string; sources: PracticeSource[]; loops: SongLoop[] } | null> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return null;

  const { data: song } = await supabase
    .from("songs")
    .select("title, artist, deezer_id")
    .eq("id", songId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!song) return null;

  const [takes, { data: coverRows }, recordings, { data: loops, error: loopsError }] = await Promise.all([
    getSongTakes(songId),
    supabase
      .from("covers")
      .select("id, media_url, media_type, description, duration_seconds, created_at")
      .eq("song_id", songId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    bandRecordingsOf(song as { title: string; artist: string | null; deezer_id: string | null }),
    supabase
      .from("song_loops")
      .select("id, source, name, start_seconds, end_seconds, speed")
      .eq("song_id", songId)
      .order("start_seconds"),
  ]);
  if (loopsError) console.error("Error fetching song loops:", loopsError);
  const covers = await signCoverMedia(coverRows ?? []);

  const sources: PracticeSource[] = [
    ...takes.map((take) => ({
      key: `take:${take.id}`,
      kind: "take" as const,
      label: take.title,
      date: take.recorded_at,
      url: take.media_url,
      mediaType: take.media_type,
      durationSeconds: take.duration_seconds,
    })),
    ...covers.map((cover) => ({
      key: `cover:${cover.id}`,
      kind: "cover" as const,
      label: (cover.description as string | null)?.trim() || null,
      date: cover.created_at as string,
      url: cover.media_url as string | null,
      mediaType: cover.media_type as "audio" | "video",
      durationSeconds: cover.duration_seconds as number | null,
    })),
    ...recordings,
  ].filter((source): source is PracticeSource => Boolean(source.url));

  return { userId: user.id, sources, loops: (loops ?? []).map(toLoop) };
}

async function bandRecordingsOf(song: { title: string; artist: string | null; deezer_id: string | null }) {
  const supabase = await createClient();
  const { data: key } = await supabase.rpc("song_match_key", { p_title: song.title, p_artist: song.artist ?? "" });
  const [byKey, byDeezer] = await Promise.all([
    key ? supabase.from("band_songs").select("id").eq("song_key", key as string) : null,
    song.deezer_id ? supabase.from("band_songs").select("id").eq("deezer_id", song.deezer_id) : null,
  ]);
  const ids = [...new Set([...(byKey?.data ?? []), ...(byDeezer?.data ?? [])].map((row) => row.id as string))];
  if (ids.length === 0) return [];

  const { data } = await supabase
    .from("band_recordings")
    .select("id, title, media_path, media_type, duration_seconds, created_at")
    .in("band_song_id", ids)
    .order("created_at", { ascending: false })
    .limit(20);
  return Promise.all(
    (data ?? []).map(async (row) => ({
      key: `recording:${row.id}`,
      kind: "recording" as const,
      label: row.title as string | null,
      date: row.created_at as string,
      url: (await signBandRecordingMedia(row.media_path as string, (row.title as string | null) ?? "ostinara")).mediaUrl,
      mediaType: row.media_type as "audio" | "video",
      durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    }))
  );
}

function toLoop(row: Record<string, unknown>): SongLoop {
  return {
    id: row.id as string,
    source: row.source as string,
    name: row.name as string,
    start: Number(row.start_seconds),
    end: Number(row.end_seconds),
    speed: row.speed as number,
  };
}

/** Garde un passage. Pro et Band (RLS comprise). */
export async function saveSongLoop(input: {
  songId: string;
  source: string;
  name: string;
  start: number;
  end: number;
  speed: number;
}): Promise<{ success: boolean; error?: string; limit?: UsageFeature; loop?: SongLoop }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const plan = await requirePaidPlan();
  if (!plan.allowed) return limitReached(plan.error ?? "", "loops");

  const name = input.name.trim().slice(0, 60);
  const passage = toPassage(input.start, input.end, null);
  if (!name || !passage || !SOURCE_PATTERN.test(input.source)) {
    return { success: false, error: await tErr("createFailed") };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("song_loops")
    .insert({
      user_id: user.id,
      song_id: input.songId,
      source: input.source,
      name,
      start_seconds: passage.start,
      end_seconds: passage.end,
      speed: clampSpeed(input.speed),
    })
    .select("id, source, name, start_seconds, end_seconds, speed")
    .single();
  if (error || !data) {
    console.error("Error saving song loop:", error);
    return { success: false, error: await tErr("createFailed") };
  }
  return { success: true, loop: toLoop(data) };
}

export async function deleteSongLoop(loopId: string): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const { error } = await supabase.from("song_loops").delete().eq("id", loopId);
  if (error) {
    console.error("Error deleting song loop:", error);
    return { success: false, error: await tErr("deleteFailed") };
  }
  return { success: true };
}
