"use server";

import { tErr } from "@/i18n/server";
import { CHART_MAX } from "@/lib/chart";
import { clampSeconds } from "@/lib/stage";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import type { Chart, ChartTarget } from "@/types";

/*
 * Les feuilles de paroles et d'accords (migration 20261220_song_charts) : la
 * mienne sur un morceau de ma biblio, ou celle du groupe sur une fiche du
 * repertoire. Tout se lit et s'ecrit sous RLS.
 */

/** `null` : feuille illisible (hors connexion, plus dans le groupe). */
export async function getChart(target: ChartTarget): Promise<Chart | null> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return null;

  const [{ data, error }, { data: settings }] = await Promise.all([
    "songId" in target
      ? supabase.from("song_charts").select("content, updated_at").eq("song_id", target.songId).maybeSingle()
      : supabase
          .from("band_song_charts")
          .select("content, updated_at, author:profiles!band_song_charts_updated_by_fkey(username, display_name)")
          .eq("band_song_id", target.bandSongId)
          .maybeSingle(),
    supabase
      .from("chart_settings")
      .select("transpose")
      .eq("user_id", user.id)
      .eq("songId" in target ? "song_id" : "band_song_id", "songId" in target ? target.songId : target.bandSongId)
      .maybeSingle(),
  ]);
  if (error) {
    console.error("Error reading chart:", error);
    return null;
  }
  const row = data as {
    content: string;
    updated_at: string;
    author?: { username: string; display_name: string | null } | null;
  } | null;
  return {
    content: row?.content ?? "",
    updatedAt: row?.updated_at ?? null,
    updatedBy: row?.author ? row.author.display_name || row.author.username : null,
    transpose: settings?.transpose ?? 0,
  };
}

/**
 * Enregistrer une feuille ; vide, elle est retiree. `expectedUpdatedAt` : la
 * version lue a l'ouverture. Si un autre membre a enregistre depuis, rien n'est
 * ecrit et `conflict` est rendu.
 */
export async function saveChart(
  target: ChartTarget,
  content: string,
  expectedUpdatedAt: string | null
): Promise<{ success: true; chart: Chart } | { success: false; error: string; conflict?: boolean }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const text = content.replace(/\r\n?/g, "\n").trimEnd();
  if (text.length > CHART_MAX) return { success: false, error: await tErr("chartTooLong") };

  const personal = "songId" in target;
  const table = personal ? "song_charts" : "band_song_charts";
  const column = personal ? "song_id" : "band_song_id";
  const id = personal ? target.songId : target.bandSongId;

  let written: unknown[] | null = [];
  let error: { code?: string } | null = null;
  if (expectedUpdatedAt === null) {
    if (text) {
      const row = personal ? { song_id: id, user_id: user.id, content: text } : { band_song_id: id, content: text };
      ({ data: written, error } = await supabase.from(table).insert(row).select("updated_at"));
    }
  } else {
    const query = text ? supabase.from(table).update({ content: text }) : supabase.from(table).delete();
    ({ data: written, error } = await query.eq(column, id).eq("updated_at", expectedUpdatedAt).select("updated_at"));
  }

  // Deja creee par quelqu'un d'autre, ou changee depuis l'ouverture.
  const missed = !error && expectedUpdatedAt !== null && (written ?? []).length === 0;
  if (error?.code === "23505" || missed) {
    const current = await getChart(target);
    if (missed && current?.updatedAt === expectedUpdatedAt) return { success: false, error: await tErr("bandReadOnly") };
    return { success: false, conflict: true, error: await tErr("chartConflict") };
  }
  if (error) {
    console.error("Error saving chart:", error);
    return { success: false, error: await tErr(error.code === "42501" && !personal ? "bandReadOnly" : "saveFailed") };
  }

  // Feuille retiree : la prochaine repart dans la tonalite ecrite.
  if (!text) await saveChartSettings(target, { transpose: 0, scrollSeconds: null });

  const chart = await getChart(target);
  if (!chart) return { success: false, error: await tErr("saveFailed") };
  return { success: true, chart };
}

/** Mes reglages de lecture sur une feuille : ils ne changent celle de personne. */
export async function saveChartSettings(
  target: ChartTarget,
  settings: { transpose?: number; scrollSeconds?: number | null; preferMine?: boolean }
): Promise<{ success: boolean }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return { success: false };

  const { transpose, scrollSeconds, preferMine } = settings;
  if (transpose !== undefined && !(Number.isInteger(transpose) && Math.abs(transpose) <= 11)) return { success: false };
  if (scrollSeconds != null && clampSeconds(scrollSeconds) !== scrollSeconds) return { success: false };

  const personal = "songId" in target;
  const { error } = await supabase.from("chart_settings").upsert(
    {
      user_id: user.id,
      ...(personal ? { song_id: target.songId } : { band_song_id: target.bandSongId }),
      // Seulement ce qui change : le reste garde sa valeur.
      ...(transpose !== undefined && { transpose }),
      ...(scrollSeconds !== undefined && { scroll_seconds: scrollSeconds }),
      ...(preferMine !== undefined && { prefer_mine: preferMine }),
    },
    { onConflict: personal ? "user_id,song_id" : "user_id,band_song_id" }
  );
  if (error) console.error("Error saving chart settings:", error);
  return { success: !error };
}
