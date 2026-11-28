"use server";

import { createClient as createServiceRoleClient } from "@supabase/supabase-js";
import { tErr } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/chat-messages";
import { notifyJamMessage } from "@/lib/notifications/chat-messages";
import { extractSongsterrId, findSongsterrTrack } from "@/lib/services/songsterr";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { bandStatus } from "@/lib/band-access";
import { isJamSessionStale } from "@/lib/jam-session";
import { BAND_SONG_DEFAULT_COLUMNS, withBandSongDefaults } from "@/lib/band-songs";
import { getBand } from "./bands";
import { sendPushNotificationToMultipleUsers, type PushT } from "@/lib/notifications";
import { getTranslations } from "next-intl/server";
import type {
  ExerciseCategory,
  Instrument,
  JamSession,
  JamSessionWithDetails,
  JamSessionMessageWithProfile,
  SetlistItemWithSongOwner,
  SetlistWithDetails,
} from "@/types";

/**
 * Ferme une jam oubliee. Service role : seul l'hote a le droit d'ecrire, et il
 * n'est peut-etre plus la. Le trigger efface le chat avec elle.
 */
async function closeForgottenJam(sessionId: string): Promise<void> {
  const admin = createServiceRoleClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const { error } = await admin
    .from("jam_sessions")
    .update({ status: "ended", ended_at: new Date().toISOString() })
    .eq("id", sessionId);
  if (error) console.error("Error closing forgotten jam session:", error);
}

// === Create a jam session (personal or band) ===
export async function createJamSession(
  bandId?: string,
  setlistId?: string
): Promise<{ success: boolean; error?: string; session?: JamSession }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  // Jam de groupe : le plan du titulaire ouvre la jam a tout le groupe.
  if (bandId) {
    const band = await getBand(bandId);
    if (!band || bandStatus(band) === "read_only") {
      return { success: false, error: await tErr("bandReadOnly") };
    }

    const { data: membership } = await supabase
      .from("band_members")
      .select("id")
      .eq("band_id", bandId)
      .eq("user_id", user.id)
      .single();

    if (!membership) {
      return { success: false, error: await tErr("notBandMember") };
    }

    // Check for existing active band session
    const { data: existingSession } = await supabase
      .from("jam_sessions")
      .select("id, updated_at")
      .eq("band_id", bandId)
      .in("status", ["waiting", "active", "paused"])
      .single();

    if (existingSession && !isJamSessionStale(existingSession)) {
      return { success: false, error: await tErr("jamAlreadyRunning") };
    }
    if (existingSession) await closeForgottenJam(existingSession.id);
  } else {
    // Personal jam: check for existing active personal session
    const { data: existingSession } = await supabase
      .from("jam_sessions")
      .select("id, updated_at")
      .is("band_id", null)
      .eq("host_id", user.id)
      .in("status", ["waiting", "active", "paused"])
      .single();

    if (existingSession && !isJamSessionStale(existingSession)) {
      return { success: false, error: await tErr("ownJamRunning") };
    }
    if (existingSession) await closeForgottenJam(existingSession.id);
  }

  // Premier element jouable de la setlist (morceau ou exercice)
  let currentSong: {
    song_id: string | null;
    song_title: string | null;
    song_artist: string | null;
  } | null = null;

  if (setlistId) {
    const { data: firstItem } = await supabase
      .from("setlist_items")
      .select(
        "item_type, song_id, song_title, song_artist, exercise_name, exercise_category"
      )
      .eq("setlist_id", setlistId)
      .in("item_type", ["song", "exercise"])
      .order("position", { ascending: true })
      .limit(1)
      .single();

    if (firstItem) {
      // Ecrit en base, partage par toute la session : dans la langue de l'hote.
      const tc = await getTranslations("common");
      const te = await getTranslations("enums");
      currentSong =
        firstItem.item_type === "exercise"
          ? {
              song_id: null,
              song_title: firstItem.exercise_name || tc("exercise"),
              song_artist: firstItem.exercise_category
                ? te(`exerciseCategory.${firstItem.exercise_category as ExerciseCategory}`)
                : tc("exercise"),
            }
          : {
              song_id: firstItem.song_id,
              song_title: firstItem.song_title,
              song_artist: firstItem.song_artist,
            };
    }
  }

  // Create session
  const { data: session, error } = await supabase
    .from("jam_sessions")
    .insert({
      band_id: bandId || null,
      host_id: user.id,
      setlist_id: setlistId || null,
      status: "waiting",
      current_song_index: currentSong ? 0 : null,
      current_song_id: currentSong?.song_id || null,
      current_song_title: currentSong?.song_title || null,
      current_song_artist: currentSong?.song_artist || null,
    })
    .select()
    .single();

  if (error) {
    console.error("Error creating jam session:", error);
    return { success: false, error: await tErr("sessionCreateFailed") };
  }

  // Add host as first participant
  await supabase.from("jam_session_participants").insert({
    session_id: session.id,
    user_id: user.id,
  });

  // Notify band members (only for band jams)
  if (bandId) {
    const { data: members } = await supabase
      .from("band_members")
      .select("user_id")
      .eq("band_id", bandId)
      .neq("user_id", user.id);

    const { data: band } = await supabase
      .from("bands")
      .select("name")
      .eq("id", bandId)
      .single();

    const { data: hostProfile } = await supabase
      .from("profiles")
      .select("username, display_name")
      .eq("id", user.id)
      .single();

    if (members && members.length > 0) {
      const hostName =
        hostProfile?.display_name || hostProfile?.username || null;
      const notifications = members.map((m) => ({
        userId: m.user_id,
        payload: (t: PushT) => ({
          title: t("jamStarted.title"),
          body: t("jamStarted.body", { name: hostName ?? t("someMember"), band: band?.name ?? "" }),
          data: { url: `/jam/${session.id}` },
        }),
        notificationType: "jam_session_started" as const,
      }));

      await sendPushNotificationToMultipleUsers(notifications);
    }
  }

  revalidatePath("/setlists");
  return { success: true, session: session as JamSession };
}

// === Get active jam session for band ===
export async function getActiveJamSession(
  bandId: string
): Promise<JamSessionWithDetails | null> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("jam_sessions")
    .select(
      `
      *,
      band:bands(*),
      host:profiles!jam_sessions_host_id_fkey(id, username, display_name, avatar_url, plan),
      participants:jam_session_participants(
        *,
        profile:profiles(id, username, display_name, avatar_url, plan)
      )
    `
    )
    .eq("band_id", bandId)
    .in("status", ["waiting", "active", "paused"])
    .single();

  if (error || !data || isJamSessionStale(data)) return null;

  // Get setlist if present
  let setlist: SetlistWithDetails | null = null;
  if (data.setlist_id) {
    const { data: setlistData } = await supabase
      .from("setlists")
      .select(
        `
        *,
        items:setlist_items(*)
      `
      )
      .eq("id", data.setlist_id)
      .single();

    if (setlistData) {
      setlist = {
        ...setlistData,
        items: setlistData.items || [],
        total_duration_seconds: 0,
        song_count: (setlistData.items || []).filter(
          (i: { item_type: string }) => i.item_type === "song"
        ).length,
      } as SetlistWithDetails;
    }
  }

  return {
    ...data,
    setlist,
  } as JamSessionWithDetails;
}

/**
 * La jam joue les valeurs de la fiche du repertoire quand la ligne n'en a pas
 * (tempo, sections, lien de tab), et montre a chacun la note de son poste.
 */
async function withMyBandSongNotes(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  items: SetlistItemWithSongOwner[]
): Promise<SetlistItemWithSongOwner[]> {
  const ids = [...new Set(items.map((item) => item.band_song?.id).filter((id): id is string => Boolean(id)))];
  const { data: notes } = ids.length
    ? await supabase.from("band_song_notes").select("band_song_id, content").eq("user_id", userId).in("band_song_id", ids)
    : { data: [] };
  const noteBySong = new Map((notes ?? []).map((note) => [note.band_song_id, note.content as string]));

  return items.map((item) =>
    withBandSongDefaults(
      item.band_song
        ? { ...item, band_song: { ...item.band_song, my_note: noteBySong.get(item.band_song.id) ?? null } }
        : item
    )
  );
}

// === Get jam session by ID ===
export async function getJamSession(
  sessionId: string
): Promise<JamSessionWithDetails | null> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("jam_sessions")
    .select(
      `
      *,
      band:bands(
        *,
        owner:profiles!bands_owner_id_fkey(id, username, display_name, avatar_url, plan),
        members:band_members(
          *,
          profile:profiles(id, username, display_name, avatar_url, plan)
        )
      ),
      host:profiles!jam_sessions_host_id_fkey(id, username, display_name, avatar_url, plan),
      participants:jam_session_participants(
        *,
        profile:profiles(id, username, display_name, avatar_url, plan)
      )
    `
    )
    .eq("id", sessionId)
    .single();

  if (error || !data) return null;

  // Get setlist if present
  let setlist: SetlistWithDetails | null = null;
  if (data.setlist_id) {
    const { data: setlistData } = await supabase
      .from("setlists")
      .select(
        `
        *,
        items:setlist_items(*, band_song:band_songs(${BAND_SONG_DEFAULT_COLUMNS}))
      `
      )
      .eq("id", data.setlist_id)
      .single();

    if (setlistData) {
      setlist = {
        ...setlistData,
        items: await withMyBandSongNotes(supabase, user.id, setlistData.items || []),
        total_duration_seconds: 0,
        song_count: (setlistData.items || []).filter(
          (i: { item_type: string }) => i.item_type === "song"
        ).length,
      } as SetlistWithDetails;
    }
  }

  return {
    ...data,
    band: data.band || null,
    setlist,
  } as JamSessionWithDetails;
}

// === Join jam session ===
export async function joinJamSession(
  sessionId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  // Check if already participant
  const { data: existing } = await supabase
    .from("jam_session_participants")
    .select("id, is_active")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .single();

  if (existing) {
    if (existing.is_active) {
      return { success: true }; // Already joined
    }
    // Reactivate
    await supabase
      .from("jam_session_participants")
      .update({ is_active: true, left_at: null })
      .eq("id", existing.id);
    return { success: true };
  }

  const { error } = await supabase.from("jam_session_participants").insert({
    session_id: sessionId,
    user_id: user.id,
  });

  if (error) {
    console.error("Error joining jam session:", error);
    return { success: false, error: await tErr("connectFailed") };
  }

  return { success: true };
}

// === Leave jam session ===
export async function leaveJamSession(
  sessionId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  const { error } = await supabase
    .from("jam_session_participants")
    .update({ is_active: false, left_at: new Date().toISOString() })
    .eq("session_id", sessionId)
    .eq("user_id", user.id);

  if (error) {
    console.error("Error leaving jam session:", error);
    return { success: false, error: await tErr("disconnectFailed") };
  }

  return { success: true };
}

// === Update jam session state ===
export async function updateJamSessionState(
  sessionId: string,
  updates: {
    status?: "waiting" | "active" | "paused" | "ended";
    bpm?: number;
    time_signature_beats?: number;
    time_signature_value?: number;
    is_metronome_playing?: boolean;
    current_song_index?: number | null;
    current_song_id?: string | null;
    current_song_title?: string | null;
    current_song_artist?: string | null;
  }
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  // Seul l'hote pilote la jam (la RLS le garantit aussi).
  const { data: jam } = await supabase
    .from("jam_sessions")
    .select("host_id")
    .eq("id", sessionId)
    .maybeSingle();

  if (jam?.host_id !== user.id) {
    return { success: false, error: await tErr("forbidden") };
  }

  const updateData: Record<string, unknown> = { ...updates };

  if (updates.status === "active") {
    // Get current session to check if already started
    const { data: current } = await supabase
      .from("jam_sessions")
      .select("started_at")
      .eq("id", sessionId)
      .single();

    if (!current?.started_at) {
      updateData.started_at = new Date().toISOString();
    }
  }
  if (updates.status === "ended") {
    updateData.ended_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("jam_sessions")
    .update(updateData)
    .eq("id", sessionId);

  if (error) {
    console.error("Error updating jam session:", error);
    return { success: false, error: await tErr("updateFailed") };
  }

  return { success: true };
}

// === End jam session ===
export async function endJamSession(
  sessionId: string
): Promise<{ success: boolean; error?: string }> {
  const result = await updateJamSessionState(sessionId, { status: "ended" });
  if (result.success) {
    revalidatePath("/setlists");
  }
  return result;
}

// === Send chat message ===
export async function sendJamMessage(
  sessionId: string,
  content: string
): Promise<{ success: boolean; error?: string; message?: JamSessionMessageWithProfile }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  const text = content.trim().slice(0, CHAT_MESSAGE_MAX_LENGTH);
  if (!text) {
    return { success: false, error: await tErr("emptyMessage") };
  }

  // Participant d'une jam de groupe active et en cours : verifie par la RLS.
  const { data: message, error } = await supabase
    .from("jam_session_messages")
    .insert({
      session_id: sessionId,
      user_id: user.id,
      content: text,
    })
    .select(`*, profile:profiles(id, username, display_name, avatar_url)`)
    .single();

  if (error || !message) {
    console.error("Error sending message:", error);
    return { success: false, error: await tErr("sendFailed") };
  }

  after(() => notifyJamMessage(message.id as string));
  return { success: true, message: message as JamSessionMessageWithProfile };
}

// === Get chat messages ===
export async function getJamMessages(
  sessionId: string,
  limit = 100
): Promise<JamSessionMessageWithProfile[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("jam_session_messages")
    .select(
      `
      *,
      profile:profiles(id, username, display_name, avatar_url)
    `
    )
    .eq("session_id", sessionId)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("Error fetching messages:", error);
    return [];
  }

  return data as JamSessionMessageWithProfile[];
}

// === Get band setlists for jam session ===
export async function getBandSetlistsForJam(
  bandId: string
): Promise<SetlistWithDetails[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("setlists")
    .select(
      `
      *,
      items:setlist_items(*)
    `
    )
    .eq("band_id", bandId)
    .eq("is_personal", false)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching band setlists:", error);
    return [];
  }

  return (data || []).map((setlist) => ({
    ...setlist,
    items: setlist.items || [],
    total_duration_seconds: 0,
    song_count: (setlist.items || []).filter(
      (i: { item_type: string }) => i.item_type === "song"
    ).length,
  })) as SetlistWithDetails[];
}

// === La piste Songsterr a choisir pour son poste ===
export async function getJamTrackHint(
  tabsUrl: string,
  instrument: Instrument
): Promise<{ index: number; name: string } | null> {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  const songId = extractSongsterrId(tabsUrl);
  if (!songId) return null;

  const track = await findSongsterrTrack(songId, instrument);
  return track ? { index: track.index, name: track.name } : null;
}
