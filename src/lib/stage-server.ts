import { withBandSongDefaults } from "@/lib/band-songs";
import { bandStatus } from "@/lib/band-access";
import { getBand } from "@/lib/actions/bands";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getSetlist } from "@/lib/actions/setlists";
import { rehearsalSongKey } from "@/lib/rehearsal-log";
import type { Stage, StageSheet, StageSlide } from "@/lib/stage";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";

export type StageResult =
  | { state: "ok"; stage: Stage }
  /** Setlist perso sans abonnement, ou groupe dont le plan Band a pris fin. */
  | { state: "locked" | "band_inactive"; name: string; setlistId: string }
  | null;

/**
 * Une setlist prete pour la scene. Dans un groupe au plan Band actif, tout
 * membre y a droit ; sur ses propres setlists, il faut Pro ou Band.
 */
export async function getStage(setlistId: string): Promise<StageResult> {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const setlist = await getSetlist(setlistId);
  if (!setlist) return null;

  if (setlist.band_id) {
    const band = await getBand(setlist.band_id);
    if (!band?.members.some((member) => member.user_id === user.id)) return null;
    if (bandStatus(band) === "read_only") return { state: "band_inactive", name: setlist.name, setlistId };
  } else {
    if (setlist.user_id !== user.id) return null;
    if (!(await requirePaidPlan()).allowed) return { state: "locked", name: setlist.name, setlistId };
  }

  const supabase = await createClient();
  const items = setlist.items.map(withBandSongDefaults);
  const bandSongIds = [...new Set(items.map((item) => item.band_song_id).filter((id): id is string => Boolean(id)))];
  const none = Promise.resolve({ data: [] as never[] });

  const [{ data: bandCharts }, { data: myNotes }, { data: owned }, { data: settings }] = await Promise.all([
    bandSongIds.length
      ? supabase.from("band_song_charts").select("band_song_id, content").in("band_song_id", bandSongIds)
      : none,
    bandSongIds.length
      ? supabase.from("band_song_notes").select("band_song_id, content").eq("user_id", user.id).in("band_song_id", bandSongIds)
      : none,
    // Sans les textes : on ne charge ensuite que ceux de cette setlist.
    supabase.from("song_charts").select("song_id, song:songs!inner(title, artist, deezer_id)").eq("user_id", user.id),
    supabase
      .from("chart_settings")
      .select("song_id, band_song_id, transpose, scroll_seconds, prefer_mine")
      .eq("user_id", user.id),
  ]);

  // Ma feuille : par le morceau de la ligne, sinon par titre et artiste.
  const ownedIds = new Set((owned ?? []).map((row) => row.song_id as string));
  const byKey = new Map(
    (owned ?? []).map((row) => {
      const song = row.song as unknown as { title: string; artist: string | null };
      return [rehearsalSongKey(song.title, song.artist), row.song_id as string];
    })
  );
  const mySongOf = (item: (typeof items)[number]): string | null =>
    item.item_type !== "song"
      ? null
      : item.song_id && ownedIds.has(item.song_id)
        ? item.song_id
        : (byKey.get(rehearsalSongKey(item.song_title ?? "", item.song_artist)) ?? null);

  const mySongIds = [...new Set(items.map(mySongOf).filter((id): id is string => Boolean(id)))];
  const { data: myCharts } = mySongIds.length
    ? await supabase.from("song_charts").select("song_id, content").in("song_id", mySongIds)
    : { data: [] };

  const bandContent = new Map((bandCharts ?? []).map((row) => [row.band_song_id as string, row.content as string]));
  const myContent = new Map((myCharts ?? []).map((row) => [row.song_id as string, row.content as string]));
  const noteOf = new Map((myNotes ?? []).map((row) => [row.band_song_id as string, row.content as string]));
  const settingOf = new Map(
    (settings ?? []).map((row) => [(row.song_id ?? row.band_song_id) as string, row])
  );
  const sheet = (id: string | null | undefined, content: string | undefined, target: StageSheet["target"]): StageSheet | null =>
    id && content
      ? {
          target,
          content,
          transpose: settingOf.get(id)?.transpose ?? 0,
          scrollSeconds: settingOf.get(id)?.scroll_seconds ?? null,
        }
      : null;

  const slides: StageSlide[] = [];
  let section: StageSlide["section"] = null;
  for (const item of items) {
    if (item.item_type === "section") {
      section = { name: item.section_name ?? "", notes: item.notes || null };
      continue;
    }
    const bandSongId = item.band_song_id ?? null;
    const mySongId = mySongOf(item);
    slides.push({
      id: item.id,
      section,
      title: item.song_title || item.exercise_name || "",
      artist: item.song_artist || null,
      keyNote: item.band_song?.key_note ?? null,
      keyMode: item.band_song?.key_mode ?? null,
      bpm: item.bpm || null,
      capo: item.band_song?.capo ?? null,
      tuning: item.band_song?.tuning ?? null,
      structure: item.played_sections ?? [],
      notes: item.notes || null,
      myNote: bandSongId ? (noteOf.get(bandSongId) ?? null) : null,
      durationSeconds: item.duration_seconds || null,
      band: sheet(bandSongId, bandContent.get(bandSongId ?? ""), { bandSongId: bandSongId ?? "" }),
      mine: sheet(mySongId, myContent.get(mySongId ?? ""), { songId: mySongId ?? "" }),
      preferMine: Boolean(bandSongId && settingOf.get(bandSongId)?.prefer_mine),
    });
    section = null;
  }

  return { state: "ok", stage: { setlistId, name: setlist.name, bandName: setlist.band?.name ?? null, slides } };
}
