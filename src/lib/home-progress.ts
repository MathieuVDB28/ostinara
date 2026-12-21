import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import { mondayOf, parisDay, shiftDay } from "@/lib/streak";
import { songTempoProgress } from "@/lib/song-progress";
import { projectTempoGoal, type TempoGoalStatus } from "@/lib/tempo-goals";
import { computeBpmGains } from "@/lib/year-recap";
import { closestBadge, nextStep } from "@/lib/session-debrief";
import type { BadgeStatus } from "@/lib/badges/catalog";
import type { Instrument, RoutineWithItems, Song, SongPracticeStats, WeeklyPlan } from "@/types";

/**
 * « Ou j'en suis », en tete de l'accueil : la semaine, le mois, le morceau
 * le plus proche de son tempo, le prochain badge et une session a lancer.
 *
 * Lu cote serveur par la page d'accueil, qui a deja les morceaux, le plan,
 * les routines et les badges : ici, seulement les sessions des deux
 * derniers mois et les morceaux maitrises du mois.
 */

export interface HomeProgress {
  week: {
    /** Minutes jouees chaque jour, lundi a dimanche. */
    days: number[];
    /** Index du jour (0 = lundi). */
    today: number;
    minutes: number;
    /** Objectif « minutes » du plan de la semaine, s'il y en a un. */
    goal: number | null;
  };
  month: {
    bpmGained: number;
    mastered: number;
    minutes: number;
    /** Le mois dernier, au meme jour. */
    lastMonthMinutes: number;
  };
  almost: {
    song: Pick<Song, "id" | "title" | "artist" | "cover_url">;
    instrument: Instrument;
    best: number;
    target: number;
    /** 0 a 100, la progression du tempo (12 frettes). */
    percent: number;
    goal: { bpm: number; date: string; status: TempoGoalStatus; daysLeft: number } | null;
  } | null;
  badge: { id: string; level: number; value: number; next: number } | null;
  suggestion: HomeSuggestion | null;
}

export type HomeSuggestion = {
  source: "path" | "routine" | "plan" | "tempo" | "last";
  href: string;
  minutes: number;
  /** Ce que la session contient, dans l'ordre. */
  items: { kind: "song" | "exercise"; title: string; bpm: number | null; minutes: number | null }[];
  /** Le nom de la routine (ou du parcours), quand la suggestion en vient. */
  routineName: string | null;
  /** Parcours guide : la seance et le total. */
  pathDay?: number;
  pathTotal?: number;
};

/** La seance du jour d'un parcours guide en cours (lib/paths/server.ts). */
export interface HomePathSession {
  pathId: string;
  name: string;
  day: number;
  total: number;
  items: { name: string; bpm: number; minutes: number }[];
}

const DEFAULT_MINUTES = 20;

export async function getHomeProgress({
  songs,
  songStats,
  weeklyPlan,
  routines,
  badges,
  averageSessionMinutes,
  lastSongId,
  todayPath = null,
}: {
  songs: Song[];
  songStats: Record<string, SongPracticeStats>;
  weeklyPlan: WeeklyPlan | null;
  routines: RoutineWithItems[];
  badges: BadgeStatus[] | null;
  averageSessionMinutes: number;
  lastSongId: string | null;
  todayPath?: HomePathSession | null;
}): Promise<HomeProgress> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id ?? "";
  const primary = await getMyPrimaryInstrument();

  const today = parisDay();
  const monday = mondayOf(today);
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthStart = shiftDay(monthStart, -1).slice(0, 7) + "-01";
  const sameDayLastMonth = (() => {
    const day = Number(today.slice(8, 10));
    const lastDayOfLastMonth = Number(shiftDay(monthStart, -1).slice(8, 10));
    return `${lastMonthStart.slice(0, 8)}${String(Math.min(day, lastDayOfLastMonth)).padStart(2, "0")}`;
  })();
  // Une marge d'un jour : le filtre se fait ensuite au jour de Paris.
  const since = new Date(`${shiftDay([lastMonthStart, monday].sort()[0], -1)}T00:00:00Z`).toISOString();

  const [sessions, mastered] = await Promise.all([
    fetchAllRows<{ id: string; practiced_at: string; duration_minutes: number; song_id: string | null; bpm_achieved: number | null; instrument: Instrument | null }>(
      (from, to) =>
        supabase
          .from("practice_sessions")
          .select("id, practiced_at, duration_minutes, song_id, bpm_achieved, instrument")
          .eq("user_id", userId)
          .gte("practiced_at", since)
          .order("id")
          .range(from, to)
    ),
    supabase
      .from("activities")
      .select("reference_id")
      .eq("user_id", userId)
      .eq("type", "song_mastered")
      .gte("created_at", new Date(`${shiftDay(monthStart, -1)}T23:00:00Z`).toISOString()),
  ]);

  // Semaine
  const days = Array.from({ length: 7 }, () => 0);
  let monthMinutes = 0;
  let lastMonthMinutes = 0;
  const monthRows: typeof sessions = [];
  for (const s of sessions) {
    const day = parisDay(s.practiced_at);
    if (day >= monday && day <= today) {
      const index = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${monday}T00:00:00Z`)) / 86_400_000);
      days[index] += s.duration_minutes;
    }
    if (day >= monthStart && day <= today) {
      monthMinutes += s.duration_minutes;
      monthRows.push(s);
    } else if (day >= lastMonthStart && day <= sameDayLastMonth) {
      lastMonthMinutes += s.duration_minutes;
    }
  }
  const todayIndex = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${monday}T00:00:00Z`)) / 86_400_000);
  const minutesGoal = weeklyPlan?.goals.find((g) => g.kind === "minutes")?.target_value ?? null;

  // BPM gagnes ce mois : le meilleur du mois contre le meilleur d'avant.
  const monthSongIds = [...new Set(monthRows.map((r) => r.song_id).filter((id): id is string => !!id))];
  const bestBefore = new Map<string, number>();
  if (monthSongIds.length) {
    const prior = await fetchAllRows<{ id: string; song_id: string; instrument: Instrument | null; bpm_achieved: number; practiced_at: string }>(
      (from, to) =>
        supabase
          .from("practice_sessions")
          .select("id, song_id, instrument, bpm_achieved, practiced_at")
          .eq("user_id", userId)
          .in("song_id", monthSongIds)
          .not("bpm_achieved", "is", null)
          .order("id")
          .range(from, to)
    );
    for (const row of prior) {
      if (parisDay(row.practiced_at) >= monthStart) continue;
      const key = `${row.song_id}:${row.instrument ?? primary}`;
      bestBefore.set(key, Math.max(bestBefore.get(key) ?? 0, row.bpm_achieved));
    }
  }
  const bpmGained = computeBpmGains(monthRows, bestBefore, primary).total;

  // Presque la : le morceau pas encore maitrise le plus proche de son tempo.
  let almost: HomeProgress["almost"] = null;
  for (const song of songs) {
    if (song.status === "mastered") continue;
    const best = songStats[song.id]?.bestBpm ?? null;
    if (!best) continue;
    const tempo = songTempoProgress(song, best);
    if (!tempo || tempo.achieved >= tempo.target) continue;
    if (!almost || tempo.percent > almost.percent) {
      const part = song.parts?.find((p) => p.instrument === primary) ?? null;
      almost = {
        song: { id: song.id, title: song.title, artist: song.artist, cover_url: song.cover_url },
        instrument: primary,
        best,
        target: tempo.target,
        percent: tempo.percent,
        goal: part?.goal_bpm && part.goal_date ? { bpm: part.goal_bpm, date: part.goal_date, status: "unknown", daysLeft: 0 } : null,
      };
    }
  }
  if (almost?.goal) {
    const points = await supabase
      .from("practice_sessions")
      .select("practiced_at, bpm_achieved, instrument")
      .eq("user_id", userId)
      .eq("song_id", almost.song.id)
      .not("bpm_achieved", "is", null);
    const projection = projectTempoGoal(
      (points.data ?? [])
        .filter((p) => ((p.instrument as Instrument | null) ?? primary) === primary)
        .map((p) => ({ date: parisDay(p.practiced_at as string), bpm: p.bpm_achieved as number })),
      almost.goal.bpm,
      almost.goal.date,
      today
    );
    almost.goal = { ...almost.goal, status: projection.status, daysLeft: projection.daysLeft };
  }

  return {
    week: { days, today: todayIndex, minutes: days.reduce((a, b) => a + b, 0), goal: minutesGoal },
    month: {
      bpmGained,
      mastered: new Set((mastered.data ?? []).map((a) => a.reference_id)).size,
      minutes: monthMinutes,
      lastMonthMinutes,
    },
    almost,
    badge: closestBadge(badges ?? []),
    suggestion: todayPath
      ? {
          source: "path",
          href: `/jouer?parcours=${todayPath.pathId}`,
          minutes: todayPath.items.reduce((sum, i) => sum + i.minutes, 0),
          items: todayPath.items.map((i) => ({ kind: "exercise" as const, title: i.name, bpm: i.bpm, minutes: i.minutes })),
          routineName: todayPath.name,
          pathDay: todayPath.day,
          pathTotal: todayPath.total,
        }
      : pickHomeSuggestion({ routines, weeklyPlan, almost, songs, songStats, lastSongId, averageSessionMinutes }),
  };
}

/**
 * La session proposee, quand aucun parcours guide n'attend sa seance du
 * jour (elle passe alors en premier) : une routine d'abord (la derniere modifiee), puis un
 * objectif de la semaine sur un morceau, sinon le morceau le plus proche de
 * son tempo, sinon celui de la derniere session.
 */
function pickHomeSuggestion({
  routines,
  weeklyPlan,
  almost,
  songs,
  songStats,
  lastSongId,
  averageSessionMinutes,
}: {
  routines: RoutineWithItems[];
  weeklyPlan: WeeklyPlan | null;
  almost: HomeProgress["almost"];
  songs: Song[];
  songStats: Record<string, SongPracticeStats>;
  lastSongId: string | null;
  averageSessionMinutes: number;
}): HomeSuggestion | null {
  const minutes = Math.max(10, Math.round((averageSessionMinutes || DEFAULT_MINUTES) / 5) * 5);

  const routine = [...routines]
    .filter((r) => r.items.length > 0)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
  if (routine) {
    const items = routine.items.map((item) => ({
      kind: item.item_type,
      title: (item.item_type === "song" ? item.song_title : item.exercise_name) ?? "",
      bpm: item.bpm ?? null,
      minutes: item.duration_seconds ? Math.round(item.duration_seconds / 60) : null,
    }));
    const total = items.reduce((s, i) => s + (i.minutes ?? 0), 0);
    return { source: "routine", href: `/jouer?routine=${routine.id}`, minutes: total || minutes, items, routineName: routine.name };
  }

  const goal = weeklyPlan?.goals.find((g) => !g.done && g.song_id && g.song && g.song.status !== "mastered");
  if (goal?.song) {
    const best = songStats[goal.song.id]?.bestBpm ?? null;
    const bpm = goal.kind === "tempo" && goal.target_value ? Math.min(goal.target_value, best ? nextStep(best, goal.target_value) : goal.target_value) : null;
    return {
      source: "plan",
      href: `/jouer?song=${goal.song.id}`,
      minutes,
      items: [{ kind: "song", title: goal.song.title, bpm, minutes }],
      routineName: null,
    };
  }

  if (almost) {
    return {
      source: "tempo",
      href: `/jouer?song=${almost.song.id}`,
      minutes,
      items: [{ kind: "song", title: almost.song.title, bpm: nextStep(almost.best, almost.target), minutes }],
      routineName: null,
    };
  }

  const last = songs.find((s) => s.id === lastSongId);
  if (last) {
    return {
      source: "last",
      href: `/jouer?song=${last.id}`,
      minutes,
      items: [{ kind: "song", title: last.title, bpm: songStats[last.id]?.bestBpm ?? null, minutes }],
      routineName: null,
    };
  }
  return null;
}
