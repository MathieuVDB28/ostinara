"use server";

import { after } from "next/server";
import { tErr } from "@/i18n/server";
import { notifyBandMessage } from "@/lib/notifications/chat-messages";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/chat-messages";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import type { BandMessageWithProfile } from "@/types";

// === Get band messages (general chat or rehearsal thread) ===
export async function getBandMessages(
  bandId: string,
  rehearsalId?: string | null,
  limit: number = 50,
  offset: number = 0
): Promise<BandMessageWithProfile[]> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return [];

  let query = supabase
    .from("band_messages")
    .select(`
      *,
      profile:profiles(id, username, display_name, avatar_url, plan)
    `)
    .eq("band_id", bandId)
    // Les plus recents : au-dela de la limite, le fil ne doit pas s'arreter
    // aux premiers messages du groupe. Remis dans l'ordre de lecture plus bas.
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (rehearsalId) {
    query = query.eq("rehearsal_id", rehearsalId);
  } else {
    query = query.is("rehearsal_id", null);
  }

  const { data: messages, error } = await query;

  if (error) {
    console.error("Error fetching band messages:", error);
    return [];
  }

  return (messages as BandMessageWithProfile[]).reverse();
}

// === Send band message ===
export async function sendBandMessage(
  bandId: string,
  content: string,
  rehearsalId?: string | null
): Promise<{ success: boolean; error?: string; message?: BandMessageWithProfile }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const text = content.trim().slice(0, CHAT_MESSAGE_MAX_LENGTH);
  if (!text) return { success: false, error: await tErr("emptyMessage") };

  // Membre d'un groupe actif : verifie par la policy d'insertion (RLS).
  const { data: message, error } = await supabase
    .from("band_messages")
    .insert({
      band_id: bandId,
      rehearsal_id: rehearsalId || null,
      user_id: user.id,
      content: text,
    })
    .select(`*, profile:profiles(id, username, display_name, avatar_url, plan)`)
    .single();

  if (error || !message) {
    console.error("Error sending band message:", error);
    return { success: false, error: await tErr("messageSendFailed") };
  }

  after(() => notifyBandMessage(message.id as string));
  return { success: true, message: message as BandMessageWithProfile };
}

// === Delete own message ===
export async function deleteBandMessage(
  messageId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const { error } = await supabase
    .from("band_messages")
    .delete()
    .eq("id", messageId)
    .eq("user_id", user.id);

  if (error) {
    console.error("Error deleting message:", error);
    return { success: false, error: await tErr("deleteFailed") };
  }

  return { success: true };
}
