"use server";

import { revalidatePath } from "next/cache";
import { createClient as createServiceRoleClient } from "@supabase/supabase-js";
import { tErr } from "@/i18n/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { createGoal, deleteGoal, updateGoal } from "@/lib/actions/goals";
import { requirePaidPlan } from "@/lib/actions/plan";
import { recordingMediaType } from "@/lib/band-recordings";
import { signCoverMedia } from "@/lib/storage/cover-media";
import { parisDay } from "@/lib/streak";
import type { Instrument, SongTake } from "@/types";
import { limitReached } from "@/lib/usage-server";
import type { UsageFeature } from "@/lib/usage-features";

/*
 * Fonctions Pro : objectif de tempo date (par morceau et par instrument) et
 * prises privees d'un morceau, a comparer avec ses covers.
 */

// === Objectif de tempo date ===

/** Pose ou retire l'objectif d'un instrument sur un morceau. `null` le retire. */
export async function setTempoGoal(
  songId: string,
  instrument: Instrument,
  goal: { bpm: number; date: string } | null
): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  // Retirer reste possible apres un retour en Free ; poser est reserve au Pro.
  if (goal) {
    const plan = await requirePaidPlan();
    if (!plan.allowed) return { success: false, error: plan.error };
    if (!Number.isInteger(goal.bpm) || goal.bpm < 20 || goal.bpm > 300 || !/^\d{4}-\d{2}-\d{2}$/.test(goal.date)) {
      return { success: false, error: await tErr("tempoGoalInvalid") };
    }
  }

  // La source est `goals` (page Objectifs) ; song_parts en garde la copie
  // (trigger mirror_tempo_goal, migration 20261212).
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("goals")
    .select("id, end_date")
    .eq("user_id", user.id)
    .eq("kind", "tempo")
    .eq("song_id", songId)
    .eq("instrument", instrument)
    .is("reached_at", null)
    .order("end_date", { ascending: false });
  if (error) {
    console.error("Error reading tempo goals:", error);
    return { success: false, error: await tErr("updateFailed") };
  }

  if (!goal) {
    for (const row of rows ?? []) {
      const result = await deleteGoal(row.id);
      if (!result.success) return result;
    }
    revalidatePath("/biblio");
    return { success: true };
  }

  // Un objectif encore ouvert se corrige ; une date passee reste dans l'historique.
  const open = (rows ?? []).find((row) => row.end_date >= parisDay());
  const result = open
    ? await updateGoal(open.id, { target: goal.bpm, periodKind: "custom", end: goal.date })
    : await createGoal({ kind: "tempo", target: goal.bpm, songId, instrument, periodKind: "custom", start: parisDay(), end: goal.date });
  if (!result.success) return { success: false, error: result.error };

  revalidatePath("/biblio");
  return { success: true };
}

// === Prises privees ===

function serviceRole() {
  return createServiceRoleClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

function toTake(row: Record<string, unknown>): SongTake {
  return {
    ...(row as unknown as SongTake),
    duration_seconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    file_size_bytes: row.file_size_bytes === null ? null : Number(row.file_size_bytes),
  };
}

/** Les prises d'un morceau, de la plus recente a la plus ancienne, avec leurs liens signes. */
export async function getSongTakes(songId: string): Promise<SongTake[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("song_takes")
    .select("*")
    .eq("song_id", songId)
    .order("recorded_at", { ascending: false });
  if (error) console.error("Error fetching song takes:", error);
  const takes = (data ?? []).map(toTake);
  const signed = await signCoverMedia(takes.map((take) => ({ ...take, media_url: take.media_path })));
  return signed.map(({ media_url, ...take }) => ({ ...take, media_url: media_url ?? null }));
}

/** Puis-je ajouter une prise a ce morceau ? Free : 2, sur un seul morceau. */
export async function canAddSongTake(songId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("can_add_take", { p_song: songId });
  if (error) console.error("Error checking take allowance:", error);
  return data === true;
}

/** Enregistre la ligne d'une prise deja envoyee dans <moi>/takes/<morceau>/. */
export async function createSongTake(input: {
  songId: string;
  instrument: Instrument | null;
  title: string | null;
  mediaPath: string;
  mimeType: string;
  durationSeconds: number | null;
  fileSizeBytes: number;
}): Promise<{ success: boolean; error?: string; limit?: UsageFeature; take?: SongTake }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const mediaType = recordingMediaType(input.mimeType);
  if (!mediaType) return { success: false, error: await tErr("createFailed") };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("song_takes")
    .insert({
      user_id: user.id,
      song_id: input.songId,
      instrument: input.instrument,
      title: input.title?.trim().slice(0, 120) || null,
      media_path: input.mediaPath,
      media_type: mediaType,
      mime_type: input.mimeType.slice(0, 100),
      duration_seconds:
        input.durationSeconds !== null && Number.isFinite(input.durationSeconds)
          ? Math.round(input.durationSeconds * 100) / 100
          : null,
      file_size_bytes: Math.max(0, Math.round(input.fileSizeBytes)),
    })
    .select("*")
    .single();

  if (error || !data) {
    console.error("Error creating song take:", error);
    // Ligne refusee : le fichier envoye ne doit pas rester compter dans les 20 Go.
    await serviceRole().storage.from("covers").remove([input.mediaPath]);
    // Free : 2 prises sur un seul morceau (RLS, `can_add_take`).
    if (error?.code === "42501") return limitReached(await tErr("takeLimit"), "takes");
    return {
      success: false,
      error: error?.code === "53100" ? await tErr("coverStorageFull", { limit: 20 }) : await tErr("createFailed"),
    };
  }

  const [take] = await getSongTakesByIds([data.id as string]);
  return { success: true, take };
}

async function getSongTakesByIds(ids: string[]): Promise<SongTake[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("song_takes").select("*").in("id", ids);
  const takes = (data ?? []).map(toTake);
  const signed = await signCoverMedia(takes.map((take) => ({ ...take, media_url: take.media_path })));
  return signed.map(({ media_url, ...take }) => ({ ...take, media_url: media_url ?? null }));
}

/** Supprimer une prise et son fichier (meme apres un retour en Free). */
export async function deleteSongTake(takeId: string): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("song_takes")
    .delete()
    .eq("id", takeId)
    .select("media_path")
    .maybeSingle();
  if (error || !data) return { success: false, error: await tErr("deleteFailed") };
  const { error: storageError } = await serviceRole().storage.from("covers").remove([data.media_path]);
  if (storageError) console.error("Error removing take file:", storageError);
  // Un avant / apres partage avec cette prise n'a plus rien a montrer.
  await supabase
    .from("activities")
    .delete()
    .eq("user_id", user.id)
    .eq("type", "before_after")
    .or(`metadata->>before_take_id.eq.${takeId},metadata->>after_take_id.eq.${takeId}`);
  revalidatePath("/feed");
  return { success: true };
}

/* ------------------------------------------------------------------------
 * Avant / apres : deux prises d'un morceau, partagees dans le feed.
 *
 * L'activite `before_after` garde les deux ids ; les prises restent privees,
 * le feed signe leurs liens au moment de servir la carte (lib/actions/
 * activities.ts). Une seule carte par morceau : repartager remplace.
 * --------------------------------------------------------------------- */

/** Les prises comparees dans la carte du feed de ce morceau, si elle existe. */
export async function getBeforeAfterShare(
  songId: string
): Promise<{ beforeTakeId: string; afterTakeId: string } | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("activities")
    .select("metadata")
    .eq("user_id", user.id)
    .eq("type", "before_after")
    .eq("reference_id", songId)
    .limit(1)
    .maybeSingle();
  const meta = data?.metadata as { before_take_id?: string; after_take_id?: string } | null;
  return meta?.before_take_id && meta.after_take_id
    ? { beforeTakeId: meta.before_take_id, afterTakeId: meta.after_take_id }
    : null;
}

export async function shareBeforeAfter(input: {
  songId: string;
  beforeTakeId: string;
  afterTakeId: string;
  beforeBpm: number | null;
  afterBpm: number | null;
}): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const supabase = await createClient();
  const [{ data: takes }, { data: song }] = await Promise.all([
    supabase
      .from("song_takes")
      .select("id, song_id, recorded_at, media_type, instrument")
      .in("id", [input.beforeTakeId, input.afterTakeId]),
    supabase.from("songs").select("id, title, artist, cover_url").eq("id", input.songId).maybeSingle(),
  ]);
  const before = takes?.find((take) => take.id === input.beforeTakeId);
  const after = takes?.find((take) => take.id === input.afterTakeId);
  if (!song || !before || !after || before.song_id !== input.songId || after.song_id !== input.songId) {
    return { success: false, error: await tErr("createFailed") };
  }

  // Une carte par morceau : la precedente laisse la place.
  await supabase.from("activities").delete().eq("user_id", user.id).eq("type", "before_after").eq("reference_id", input.songId);

  const { error } = await supabase.from("activities").insert({
    user_id: user.id,
    type: "before_after",
    reference_id: input.songId,
    metadata: {
      title: song.title,
      artist: song.artist,
      cover_url: song.cover_url,
      instrument: (after.instrument as Instrument | null) ?? null,
      before_take_id: before.id,
      after_take_id: after.id,
      before_date: before.recorded_at,
      after_date: after.recorded_at,
      before_bpm: input.beforeBpm,
      after_bpm: input.afterBpm,
    },
  });
  if (error) {
    console.error("Error sharing before/after:", error);
    return { success: false, error: await tErr("activityCreateFailed") };
  }
  revalidatePath("/feed");
  return { success: true };
}

export async function unshareBeforeAfter(songId: string): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const { error } = await supabase
    .from("activities")
    .delete()
    .eq("user_id", user.id)
    .eq("type", "before_after")
    .eq("reference_id", songId);
  if (error) return { success: false, error: await tErr("deleteFailed") };
  revalidatePath("/feed");
  return { success: true };
}
