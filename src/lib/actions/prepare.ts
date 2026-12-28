"use server";

import { getBand } from "@/lib/actions/bands";
import { bandStatus } from "@/lib/band-access";
import { signBandRecordingMedia } from "@/lib/storage/band-recording-media";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import type { Preparation, PreparationRecording } from "@/types";

const DAY = 86_400_000;

/**
 * De quoi preparer une repete ou un concert : la setlist, et les
 * enregistrements du groupe sur ses morceaux, dans l'ordre ou on les joue.
 * Reservee aux membres d'un groupe actif (le plan du titulaire).
 */
export async function getPreparation(setlistId: string, rehearsalId: string | null): Promise<Preparation | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();

  const { data: setlist } = await supabase
    .from("setlists")
    .select("id, name, band_id, concert_date, items:setlist_items(position, band_song_id, song_title)")
    .eq("id", setlistId)
    .maybeSingle();
  if (!setlist?.band_id) return null;
  const band = await getBand(setlist.band_id);
  if (!band?.members.some((member) => member.user_id === user.id)) return null;

  const { data: rehearsal } = rehearsalId
    ? await supabase
        .from("rehearsals")
        .select("id, title, date, end_date")
        .eq("id", rehearsalId)
        .eq("band_id", setlist.band_id)
        .maybeSingle()
    : { data: null };

  const items = [...(setlist.items as { position: number; band_song_id: string | null; song_title: string | null }[])].sort(
    (a, b) => a.position - b.position
  );
  const songIds = [...new Set(items.map((item) => item.band_song_id).filter((id): id is string => Boolean(id)))];
  const { data: rows, error } = songIds.length
    ? await supabase
        .from("band_recordings")
        .select("id, title, kind, media_type, mime_type, duration_seconds, file_size_bytes, band_song_id, created_at, band_song:band_songs(title)")
        .in("band_song_id", songIds)
        .order("created_at", { ascending: false })
    : { data: [], error: null };
  // Plutot une erreur qu'une liste vide qui dirait « rien a telecharger ».
  if (error) throw error;

  const recordings = (rows ?? [])
    .map((row): PreparationRecording => ({
      id: row.id as string,
      title: row.title as string,
      kind: row.kind as PreparationRecording["kind"],
      mediaType: row.media_type as "audio" | "video",
      mimeType: (row.mime_type as string | null) ?? "",
      bytes: Number(row.file_size_bytes ?? 0),
      durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
      bandSongId: row.band_song_id as string,
      songTitle: (row.band_song as unknown as { title: string } | null)?.title ?? "",
    }))
    .sort((a, b) => songIds.indexOf(a.bandSongId) - songIds.indexOf(b.bandSongId));

  const eventEnd = rehearsal
    ? new Date(rehearsal.end_date ?? rehearsal.date).getTime()
    : setlist.concert_date
      ? new Date(`${setlist.concert_date}T00:00:00Z`).getTime() + 2 * DAY
      : 0;
  return {
    eventKey: rehearsal ? `rehearsal-${rehearsal.id}` : `concert-${setlist.id}`,
    title: rehearsal?.title || setlist.name,
    startsAt: rehearsal?.date ?? null,
    concertDate: rehearsal ? null : setlist.concert_date,
    eventEnd: Math.max(eventEnd, Date.now()),
    setlistId: setlist.id,
    setlistName: setlist.name,
    songCount: items.filter((item) => item.song_title).length,
    bandId: setlist.band_id,
    bandName: band.name,
    active: bandStatus(band) !== "read_only",
    recordings,
  };
}

/** Un lien par enregistrement, juste avant de le telecharger. Lu sous RLS ; null : plus accessible. */
export async function signRecordingDownload(recordingId: string): Promise<string | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("band_recordings").select("band_id, media_path").eq("id", recordingId).maybeSingle();
  if (!data) return null;
  const band = await getBand(data.band_id);
  if (!band || bandStatus(band) === "read_only") return null;
  return (await signBandRecordingMedia(data.media_path, "enregistrement")).mediaUrl;
}

/** Parmi ceux de l'appareil, ceux que je peux encore ecouter. Null si la lecture echoue : ne rien effacer. */
export async function getReadableRecordingIds(ids: string[]): Promise<string[] | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("band_recordings").select("id").in("id", ids.slice(0, 500));
  return error ? null : (data ?? []).map((row) => row.id as string);
}
