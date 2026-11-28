"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { openChannel } from "@/lib/realtime";
import { useDepsChanged } from "./use-deps-changed";
import { sendBandMessage } from "@/lib/actions/band-messages";
import type { BandMessageWithProfile, Profile } from "@/types";

interface UseBandChatOptions {
  bandId: string;
  rehearsalId?: string | null;
  initialMessages: BandMessageWithProfile[];
}

export interface UseBandChatReturn {
  messages: BandMessageWithProfile[];
  isConnected: boolean;
  /** Rend une erreur a afficher, ou null si le message est parti. */
  sendMessage: (content: string) => Promise<string | null>;
}

const PROFILE_COLUMNS = "id, username, display_name, avatar_url, plan";

/** Ajoute sans doublon, dans l'ordre d'envoi. */
function mergeMessages(current: BandMessageWithProfile[], incoming: BandMessageWithProfile[]) {
  const known = new Set(current.map((message) => message.id));
  const added = incoming.filter((message) => !known.has(message.id));
  if (added.length === 0) return current;
  return [...current, ...added].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/**
 * Le fil du chat d'un groupe (general, ou celui d'une repete), en direct.
 *
 * A monter dans la page et non dans le panneau du chat : le fil reste a jour
 * quand on ferme puis rouvre le chat.
 */
export function useBandChat({
  bandId,
  rehearsalId,
  initialMessages,
}: UseBandChatOptions): UseBandChatReturn {
  const supabase = createClient();
  const [messages, setMessages] = useState<BandMessageWithProfile[]>(initialMessages);
  const [isConnected, setIsConnected] = useState(false);
  const profilesRef = useRef(new Map<string, Profile>());

  // La page rechargee (router.refresh) apporte les derniers messages du serveur.
  if (useDepsChanged([initialMessages])) setMessages((current) => mergeMessages(current, initialMessages));

  useEffect(() => {
    for (const message of messages) {
      if (message.profile) profilesRef.current.set(message.user_id, message.profile);
    }
  }, [messages]);

  useEffect(() => {
    const topic = rehearsalId ? `band-chat:${bandId}:${rehearsalId}` : `band-chat:${bandId}`;

    const profileOf = async (id: string): Promise<Profile | null> => {
      const known = profilesRef.current.get(id);
      if (known) return known;
      const { data } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle();
      if (data) profilesRef.current.set(id, data as Profile);
      return (data as Profile | null) ?? null;
    };

    // Ce qui a pu arriver pendant une coupure (telephone en veille, reseau).
    const catchUp = async () => {
      let query = supabase
        .from("band_messages")
        .select(`*, profile:profiles(${PROFILE_COLUMNS})`)
        .eq("band_id", bandId)
        .order("created_at", { ascending: false })
        .limit(50);
      query = rehearsalId ? query.eq("rehearsal_id", rehearsalId) : query.is("rehearsal_id", null);
      const { data } = await query;
      if (data) setMessages((current) => mergeMessages(current, data as BandMessageWithProfile[]));
    };

    return openChannel(
      supabase,
      topic,
      undefined,
      (channel) => {
        // Realtime ne filtre que sur une colonne : on ecoute le groupe, et le
        // fil (general ou repetition) se trie ici.
        channel.on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "band_messages", filter: `band_id=eq.${bandId}` },
          async (payload) => {
            const row = payload.new as Omit<BandMessageWithProfile, "profile">;
            if ((row.rehearsal_id ?? null) !== (rehearsalId ?? null)) return;
            const profile = await profileOf(row.user_id);
            if (!profile) return;
            setMessages((current) => mergeMessages(current, [{ ...row, profile }]));
          }
        );
        // Realtime n'applique pas de filtre aux suppressions : l'id suffit.
        channel.on("postgres_changes", { event: "DELETE", schema: "public", table: "band_messages" }, (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (deletedId) setMessages((current) => current.filter((message) => message.id !== deletedId));
        });
      },
      (status) => {
        setIsConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void catchUp();
      }
    );
  }, [bandId, rehearsalId, supabase]);

  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim()) return null;
      const result = await sendBandMessage(bandId, content, rehearsalId);
      if (!result.success || !result.message) return result.error ?? "";
      // Affiche tout de suite, sans attendre l'echo du temps reel.
      setMessages((current) => mergeMessages(current, [result.message!]));
      return null;
    },
    [bandId, rehearsalId]
  );

  return { messages, isConnected, sendMessage };
}
