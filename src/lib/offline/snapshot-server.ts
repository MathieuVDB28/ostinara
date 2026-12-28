import { getExercises } from "@/lib/actions/exercises";
import { getPracticeStats } from "@/lib/actions/practice";
import { loadAgenda } from "@/lib/agenda";
import { offlineAlbums } from "@/lib/offline/changes";
import { PROFILE_INSTRUMENTS_SELECT } from "@/lib/instruments";
import { PATHS_BY_ID, pathKeys } from "@/lib/paths/catalog";
import { getMyPaths, getPathExercises, getPathSessionItems } from "@/lib/paths/server";
import type { createClient } from "@/lib/supabase/server";
import type {
  OfflineBand,
  OfflineBandSong,
  OfflineChart,
  OfflinePath,
  OfflineSession,
  OfflineSetlist,
  OfflineSetlistItem,
  OfflineSnapshot,
  ProfileInstrument,
  RehearsalRsvpStatus,
  RoutineItem,
  RoutineWithItems,
  Song,
  UserPlan,
} from "@/types";

/** Le journal hors ligne se lit, il ne s'archive pas. */
const SESSIONS_IN_SNAPSHOT = 200;
const SETLISTS_IN_SNAPSHOT = 100;
/** Seances d'avance pour chaque parcours. */
const PATH_SESSIONS_AHEAD = 7;
const DAY = 86_400_000;

type Db = Awaited<ReturnType<typeof createClient>>;

/** Une relation « au plus une ligne », que PostgREST rende un objet ou une liste. */
function one<T>(value: T | T[] | null | undefined): T | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/** Mes parcours en cours, avec leurs prochaines seances. */
async function loadPaths(db: Db, userId: string): Promise<OfflinePath[]> {
  const { data, error } = await db.from("path_enrollments").select("path_id").eq("user_id", userId);
  if (error) throw error;
  if ((data ?? []).length === 0) return [];
  const [progress, exercises] = await Promise.all([getMyPaths(), getPathExercises()]);
  return Promise.all(
    progress
      .filter((path) => !path.finished)
      .map(async ({ pathId, total, done, todayDone }) => {
        const days = Array.from({ length: PATH_SESSIONS_AHEAD }, (_, i) => done + 1 + i).filter((day) => day <= total);
        return {
          id: pathId,
          total,
          done,
          todayDone,
          exerciseIds: pathKeys(PATHS_BY_ID[pathId]!).flatMap((key) => exercises.get(key)?.id ?? []),
          sessions: await Promise.all(days.map(async (day) => ({ day, items: await getPathSessionItems(pathId, day) }))),
        };
      })
  );
}

/**
 * Tout ce que la version hors ligne montre, lu sous RLS.
 *
 * Leve a la premiere erreur : une copie incomplete remplacerait sur l'appareil
 * une copie qui, elle, etait bonne.
 */
export async function loadOfflineSnapshot(db: Db, userId: string): Promise<OfflineSnapshot> {
  const { data: memberships, error: bandsError } = await db
    .from("band_members")
    .select("band:bands(id, name)")
    .eq("user_id", userId);
  if (bandsError) throw bandsError;
  const bands = (memberships ?? [])
    .map((row) => one(row.band as unknown as { id: string; name: string } | null))
    .filter((band): band is { id: string; name: string } => Boolean(band));
  const bandIds = bands.map((band) => band.id);
  const mine = `and(user_id.eq.${userId},band_id.is.null)`;

  const albumColumns = "id, album_name, artist_name, cover_url, deezer_id, release_date, total_tracks";
  const [songs, sessions, charts, settings, setlists, bandSongs, agenda, stats, profile, routines, exercises, paths, tasks, rsvp, reviews, toListen] = await Promise.all([
    db.from("songs").select("*, parts:song_parts(instrument, status, progress_percent)").eq("user_id", userId).order("created_at", { ascending: false }),
    db
      .from("practice_sessions")
      .select("*, song:songs(id, title, artist)")
      .eq("user_id", userId)
      .order("practiced_at", { ascending: false })
      .limit(SESSIONS_IN_SNAPSHOT),
    db.from("song_charts").select("song_id, content").eq("user_id", userId),
    db.from("chart_settings").select("song_id, band_song_id, transpose").eq("user_id", userId),
    db
      .from("setlists")
      .select(
        "id, name, band_id, concert_date, items:setlist_items(id, position, item_type, song_id, song_title, song_artist, section_name, exercise_name, notes, bpm, band_song_id)"
      )
      .or(bandIds.length ? `band_id.in.(${bandIds.join(",")}),${mine}` : mine)
      .order("updated_at", { ascending: false })
      .limit(SETLISTS_IN_SNAPSHOT),
    bandIds.length
      ? db
          .from("band_songs")
          .select(
            "id, band_id, title, artist, cover_url, key_note, key_mode, bpm, tuning, capo, structure, notes, chart:band_song_charts(content), mine:band_song_notes(content)"
          )
          .in("band_id", bandIds)
          .eq("mine.user_id", userId)
          .order("title")
      : Promise.resolve({ data: [], error: null }),
    loadAgenda(db, userId, new Date(Date.now() - DAY), new Date(Date.now() + 183 * DAY)),
    getPracticeStats(),
    db.from("profiles").select(`plan, ${PROFILE_INSTRUMENTS_SELECT}`).eq("id", userId).single(),
    db.from("routines").select("*, items:routine_items(*)").eq("user_id", userId).order("updated_at", { ascending: false }),
    getExercises(),
    loadPaths(db, userId),
    bandIds.length
      ? db
          .from("rehearsal_tasks")
          .select("id, band_id, content, assignee_id")
          .in("band_id", bandIds)
          .is("done_at", null)
          .or(`assignee_id.is.null,assignee_id.eq.${userId}`)
          .order("created_at")
      : Promise.resolve({ data: [], error: null }),
    db
      .from("rehearsal_participants")
      .select("rehearsal_id, status, rehearsal:rehearsals!inner(date)")
      .eq("user_id", userId)
      .gte("rehearsal.date", new Date(Date.now() - DAY).toISOString()),
    db.from("album_reviews").select(`${albumColumns}, rating, review`).eq("user_id", userId).order("created_at", { ascending: false }),
    db.from("album_wishlist").select(albumColumns).eq("user_id", userId).order("created_at", { ascending: false }),
  ]);
  const error =
    songs.error ?? sessions.error ?? charts.error ?? settings.error ?? setlists.error ?? bandSongs.error ?? profile.error ?? routines.error ??
    tasks.error ?? rsvp.error ?? reviews.error ?? toListen.error;
  if (error) throw error;
  // getPracticeStats rend des zeros quand sa lecture echoue.
  if (stats.totalSessions === 0 && (sessions.data ?? []).length > 0) throw new Error("practice stats unavailable");

  // Les exercices de l'app existent toujours : aucun, c'est une lecture ratee.
  if (exercises.length === 0) throw new Error("exercises unavailable");

  const transposeOf = new Map(
    (settings.data ?? []).map((row) => [(row.song_id ?? row.band_song_id) as string, row.transpose as number])
  );
  const chart = (id: string, content: string | null | undefined): OfflineChart | null =>
    content ? { content, transpose: transposeOf.get(id) ?? 0 } : null;

  const bandName = new Map(bands.map((band) => [band.id, band.name]));
  const songsByBand = new Map<string, OfflineBandSong[]>();
  type BandSongRow = Omit<OfflineBandSong, "chart" | "myNote"> & {
    band_id: string;
    chart: { content: string } | { content: string }[] | null;
    mine: { content: string }[] | null;
  };
  for (const { band_id, chart: sheet, mine: note, ...song } of (bandSongs.data ?? []) as unknown as BandSongRow[]) {
    songsByBand.set(band_id, [
      ...(songsByBand.get(band_id) ?? []),
      { ...song, chart: chart(song.id, one(sheet)?.content), myNote: one(note)?.content ?? null },
    ]);
  }

  type SetlistRow = { id: string; name: string; band_id: string | null; concert_date: string | null; items: OfflineSetlistItem[] };
  return {
    generatedAt: new Date().toISOString(),
    userId,
    songs: (songs.data ?? []) as Song[],
    sessions: (sessions.data ?? []) as unknown as OfflineSession[],
    stats,
    charts: Object.fromEntries(
      (charts.data ?? []).map((row) => [row.song_id as string, chart(row.song_id as string, row.content as string)!])
    ),
    agenda,
    setlists: ((setlists.data ?? []) as unknown as SetlistRow[]).map(
      ({ band_id, items, ...setlist }): OfflineSetlist => ({
        ...setlist,
        bandName: band_id ? (bandName.get(band_id) ?? null) : null,
        items: [...items].sort((a, b) => a.position - b.position),
      })
    ),
    bands: bands.map((band): OfflineBand => ({ ...band, songs: songsByBand.get(band.id) ?? [] })),
    plan: (profile.data?.plan ?? "free") as UserPlan,
    instruments: (profile.data?.instruments ?? []) as unknown as ProfileInstrument[],
    // Deja traduits par getExercises : les autres langues ne servent plus.
    exercises: exercises.map((exercise) => ({ ...exercise, translations: undefined })),
    routines: ((routines.data ?? []) as (Omit<RoutineWithItems, "song_count" | "exercise_count">)[]).map((routine) => ({
      ...routine,
      items: [...(routine.items as RoutineItem[])].sort((a, b) => a.position - b.position),
      song_count: routine.items.filter((item) => item.item_type === "song").length,
      exercise_count: routine.items.filter((item) => item.item_type === "exercise").length,
    })),
    paths,
    tasks: (tasks.data ?? []).map((task) => ({
      id: task.id as string,
      content: task.content as string,
      bandName: bandName.get(task.band_id as string) ?? "",
      mine: task.assignee_id === userId,
      done: false,
    })),
    rsvp: Object.fromEntries((rsvp.data ?? []).map((row) => [row.rehearsal_id as string, row.status as RehearsalRsvpStatus])),
    albums: offlineAlbums(reviews.data ?? [], toListen.data ?? []),
  };
}
