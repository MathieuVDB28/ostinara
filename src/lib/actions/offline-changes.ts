"use server";

import { tErr } from "@/i18n/server";
import { createAlbumReview, updateAlbumReview } from "@/lib/actions/albums";
import { saveMyBandSongNote } from "@/lib/actions/band-songs";
import { getChart, saveChart, saveChartSettings } from "@/lib/actions/charts";
import { setRehearsalTaskDone } from "@/lib/actions/rehearsal-logs";
import { respondToRehearsal } from "@/lib/actions/rehearsals";
import { updateSong } from "@/lib/actions/songs";
import { sameText, type ChangeResult, type OfflineChange } from "@/lib/offline/changes";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";

/**
 * Rejouer une modification faite sans reseau, par la meme action qu'en ligne :
 * memes droits, memes limites, memes notifications. La renvoyer deux fois ne
 * fait rien de plus.
 */
export async function applyOfflineChange(change: OfflineChange): Promise<ChangeResult> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return { status: "refused", error: await tErr("notAuthenticated"), final: false };

  const gone = async (): Promise<ChangeResult> => ({ status: "refused", error: await tErr("offlineGone"), final: true });
  const retry = async (): Promise<ChangeResult> => ({ status: "refused", error: await tErr("updateFailed"), final: false });
  const outcome = async (result: { success: boolean; error?: string; limit?: unknown }): Promise<ChangeResult> =>
    result.success
      ? { status: "done" }
      : { status: "refused", error: result.error ?? (await tErr("updateFailed")), final: Boolean(result.limit) };

  switch (change.kind) {
    case "song_status":
    case "song_target":
    case "song_notes": {
      const { data: song, error } = await supabase
        .from("songs")
        .select("notes")
        .eq("id", change.songId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) return retry();
      if (!song) return gone();
      if (change.kind === "song_status") {
        return outcome(await updateSong(change.songId, { instrument: change.instrument, status: change.status }));
      }
      if (change.kind === "song_target") return outcome(await updateSong(change.songId, { target_bpm: change.bpm }));
      if (sameText(song.notes, change.text)) return { status: "done" };
      if (!sameText(song.notes, change.base)) return { status: "conflict", theirs: song.notes ?? "" };
      return outcome(await updateSong(change.songId, { notes: change.text }));
    }

    case "chart": {
      const target = { songId: change.songId };
      const { data: song, error } = await supabase.from("songs").select("id").eq("id", change.songId).eq("user_id", user.id).maybeSingle();
      if (error) return retry();
      if (!song) return gone();
      const current = await getChart(target);
      if (!current) return retry();
      if (sameText(current.content, change.text)) return { status: "done" };
      if (!sameText(current.content, change.base)) return { status: "conflict", theirs: current.content };
      const saved = await saveChart(target, change.text, current.updatedAt);
      if (saved.success) return { status: "done" };
      if (!saved.conflict) return outcome(saved);
      // Changee entre la lecture et l'ecriture.
      const latest = await getChart(target);
      return latest ? { status: "conflict", theirs: latest.content } : retry();
    }

    case "transpose":
      return outcome(await saveChartSettings(change.target, { transpose: change.steps }));

    case "band_note": {
      const [{ data: song, error }, { data: note, error: noteError }] = await Promise.all([
        supabase.from("band_songs").select("id").eq("id", change.bandSongId).maybeSingle(),
        supabase.from("band_song_notes").select("content").eq("band_song_id", change.bandSongId).eq("user_id", user.id).maybeSingle(),
      ]);
      if (error || noteError) return retry();
      if (!song) return gone();
      if (sameText(note?.content, change.text)) return { status: "done" };
      if (!sameText(note?.content, change.base)) return { status: "conflict", theirs: note?.content ?? "" };
      return outcome(await saveMyBandSongNote(change.bandSongId, change.text));
    }

    case "task": {
      const { data: task, error } = await supabase.from("rehearsal_tasks").select("done_at").eq("id", change.taskId).maybeSingle();
      if (error) return retry();
      if (!task) return gone();
      // Deja dans cet etat : ne pas reecrire qui l'a cochee, ni quand.
      if (Boolean(task.done_at) === change.done) return { status: "done" };
      return outcome(await setRehearsalTaskDone(change.taskId, change.done));
    }

    case "rsvp": {
      const { data: row, error } = await supabase
        .from("rehearsal_participants")
        .select("status, rehearsal:rehearsals(date, status)")
        .eq("rehearsal_id", change.rehearsalId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) return retry();
      const rehearsal = row?.rehearsal as unknown as { date: string; status: string } | null;
      if (!row || !rehearsal || rehearsal.status === "cancelled") return gone();
      if (row.status === change.status) return { status: "done" };
      if (new Date(rehearsal.date).getTime() !== new Date(change.date).getTime()) {
        return { status: "refused", error: await tErr("offlineRehearsalMoved"), final: true };
      }
      return outcome(await respondToRehearsal(change.rehearsalId, change.status));
    }

    case "album": {
      const { album } = change;
      const mine = supabase.from("album_reviews").select("id, rating, review").eq("user_id", user.id);
      // Note depuis sur un autre appareil, ou par un premier envoi dont la reponse s'est perdue.
      const { data: rows, error } = await (album.reviewId
        ? mine.eq("id", album.reviewId)
        : album.deezer_id
          ? mine.eq("deezer_id", album.deezer_id)
          : mine.eq("album_name", album.album_name).eq("artist_name", album.artist_name)
      )
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) return retry();
      const review = rows?.[0];
      if (!review) {
        if (album.reviewId) return gone();
        return outcome(
          await createAlbumReview({
            album_name: album.album_name,
            artist_name: album.artist_name,
            cover_url: album.cover_url ?? undefined,
            deezer_id: album.deezer_id ?? undefined,
            release_date: album.release_date ?? undefined,
            total_tracks: album.total_tracks ?? undefined,
            rating: change.rating,
            review: change.text || undefined,
          })
        );
      }
      // L'avis n'a pas bouge ici : celui d'en ligne reste, seule la note part.
      const textChanged = !sameText(change.text, change.base);
      if (textChanged && !sameText(review.review, change.base) && !sameText(review.review, change.text)) {
        return { status: "conflict", theirs: review.review ?? "" };
      }
      return outcome(await updateAlbumReview(review.id, { rating: change.rating, ...(textChanged && { review: change.text }) }));
    }
  }
}
