"use server";

import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { getMyPrimaryInstrument } from "@/lib/instruments-server";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getSessionGoalGains } from "@/lib/goals-server";
import { getSessionLevelGain } from "@/lib/level-server";
import { syncBadges } from "@/lib/badges/sync";
import { computeStreak, mondayOf, parisDay, shiftDay } from "@/lib/streak";
import { songTargetBpm } from "@/lib/song-progress";
import {
  closestBadge,
  pickSuggestion,
  tempoGain,
  type DebriefTempo,
  type SessionDebrief,
} from "@/lib/session-debrief";
import type { Instrument } from "@/types";

/** Assez de points pour une courbe lisible sur un telephone. */
const CURVE_POINTS = 8;

type SessionRow = {
  id: string;
  practiced_at: string;
  duration_minutes: number;
  song_id: string | null;
  bpm_achieved: number | null;
  instrument: Instrument | null;
};

type SongRow = {
  id: string;
  title: string;
  artist: string | null;
  cover_url: string | null;
  target_bpm: number | null;
  tab_bpm: number | null;
  spotify_bpm: number | null;
};

type ExerciseRow = {
  practice_session_id: string;
  exercise_id: string | null;
  exercise_name: string | null;
  bpm_achieved: number | null;
  duration_minutes: number;
};

/**
 * Le bilan d'une session qui vient d'etre enregistree au chrono : records
 * battus, semaine, serie, badge le plus proche et suite proposee. Tout est
 * lu sous RLS ; `null` si la session n'est pas la sienne ou n'existe plus.
 */
export async function getSessionDebrief(sessionKey: string): Promise<SessionDebrief | null> {
  const user = await getAuthenticatedUser();
  if (!user || !/^[0-9a-f-]{36}$/i.test(sessionKey)) return null;

  const supabase = await createClient();
  const { data: rowsData, error } = await supabase
    .from("practice_sessions")
    .select("id, practiced_at, duration_minutes, song_id, bpm_achieved, instrument")
    .eq("user_id", user.id)
    .or(`id.eq.${sessionKey},session_group_id.eq.${sessionKey}`);
  if (error || !rowsData?.length) return null;

  const rows = rowsData as SessionRow[];
  const rowIds = rows.map((r) => r.id);
  const primary = await getMyPrimaryInstrument();
  const instrument = rows[0].instrument ?? primary;
  const practicedAt = rows[0].practiced_at;
  const songIds = [...new Set(rows.map((r) => r.song_id).filter((id): id is string => !!id))];

  const today = parisDay();
  const monday = mondayOf(today);
  const lastMonday = shiftDay(monday, -7);

  const [songsRes, exercisesRes, priorSongRows, allDays, weekGoalRes, plan, badgeStatuses, level, goals] = await Promise.all([
    songIds.length
      ? supabase.from("songs").select("id, title, artist, cover_url, target_bpm, tab_bpm, spotify_bpm").in("id", songIds)
      : Promise.resolve({ data: [] as SongRow[] }),
    supabase
      .from("practice_session_exercises")
      .select("practice_session_id, exercise_id, exercise_name, bpm_achieved, duration_minutes")
      .in("practice_session_id", rowIds),
    songIds.length
      ? fetchAllRows<SessionRow>((from, to) =>
          supabase
            .from("practice_sessions")
            .select("id, practiced_at, duration_minutes, song_id, bpm_achieved, instrument")
            .eq("user_id", user.id)
            .in("song_id", songIds)
            .not("bpm_achieved", "is", null)
            .order("id")
            .range(from, to)
        )
      : Promise.resolve([] as SessionRow[]),
    fetchAllRows<{ id: string; practiced_at: string; duration_minutes: number }>((from, to) =>
      supabase
        .from("practice_sessions")
        .select("id, practiced_at, duration_minutes")
        .eq("user_id", user.id)
        .order("id")
        .range(from, to)
    ),
    supabase
      .from("weekly_goals")
      .select("target_value")
      .eq("user_id", user.id)
      .eq("week_start", monday)
      .eq("kind", "minutes")
      .limit(1),
    requirePaidPlan(),
    syncBadges({ revalidate: false }),
    getSessionLevelGain(rowIds, instrument, practicedAt),
    // Un objectif illisible ne doit pas priver du bilan.
    getSessionGoalGains(rowIds, practicedAt).catch((goalError) => {
      console.error("Error reading session goals:", goalError);
      return [];
    }),
  ]);

  const songs = new Map(((songsRes.data ?? []) as SongRow[]).map((s) => [s.id, s]));
  const exercises = (exercisesRes.data ?? []) as ExerciseRow[];
  const current = new Set(rowIds);

  // Tempos des morceaux : le meilleur de la session contre le meilleur d'avant.
  const tempos: DebriefTempo[] = [];
  for (const songId of songIds) {
    const song = songs.get(songId);
    if (!song) continue;
    const mine = rows.filter((r) => r.song_id === songId && r.bpm_achieved);
    if (!mine.length) continue;
    const partInstrument = mine[0].instrument ?? primary;
    const bpm = Math.max(...mine.map((r) => r.bpm_achieved!));
    const before = priorSongRows.filter(
      (r) => r.song_id === songId && !current.has(r.id) && (r.instrument ?? primary) === partInstrument
    );
    tempos.push({
      kind: "song",
      id: songId,
      title: song.title,
      subtitle: song.artist,
      cover_url: song.cover_url,
      bpm,
      previous: before.length ? Math.max(...before.map((r) => r.bpm_achieved!)) : null,
      target:
        songTargetBpm({
          target_bpm: song.target_bpm ?? undefined,
          tab_bpm: song.tab_bpm ?? undefined,
          spotify_bpm: song.spotify_bpm ?? undefined,
        })?.bpm ?? null,
    });
  }

  // Tempos des exercices, contre leurs sessions d'avant.
  const exerciseKeys = new Map<string, ExerciseRow[]>();
  for (const e of exercises) {
    if (!e.bpm_achieved) continue;
    const key = e.exercise_id ?? `name:${e.exercise_name ?? ""}`;
    exerciseKeys.set(key, [...(exerciseKeys.get(key) ?? []), e]);
  }
  if (exerciseKeys.size) {
    const ids = [...exerciseKeys.keys()].filter((k) => !k.startsWith("name:"));
    const { data: priorExercises } = ids.length
      ? await supabase
          .from("practice_session_exercises")
          .select("practice_session_id, exercise_id, bpm_achieved, practice_sessions!inner(user_id)")
          .in("exercise_id", ids)
          .eq("practice_sessions.user_id", user.id)
          .not("bpm_achieved", "is", null)
      : { data: [] };
    for (const [key, list] of exerciseKeys) {
      const before = (priorExercises ?? []).filter(
        (p) => p.exercise_id === key && !current.has(p.practice_session_id as string)
      ) as { bpm_achieved: number }[];
      tempos.push({
        kind: "exercise",
        id: key,
        title: list[0].exercise_name ?? "",
        subtitle: null,
        cover_url: null,
        bpm: Math.max(...list.map((e) => e.bpm_achieved!)),
        previous: before.length ? Math.max(...before.map((p) => p.bpm_achieved)) : null,
        target: null,
      });
    }
  }

  const records = tempos.filter((t) => tempoGain(t) > 0).sort((a, b) => tempoGain(b) - tempoGain(a));
  const others = tempos.filter((t) => tempoGain(t) === 0);

  // La courbe du premier record de morceau (Pro / Band).
  let curve: SessionDebrief["curve"] = null;
  const curveSong = records.find((r) => r.kind === "song");
  if (plan.allowed && curveSong) {
    const byDay = new Map<string, number>();
    for (const r of priorSongRows.filter((r) => r.song_id === curveSong.id)) {
      const day = parisDay(r.practiced_at);
      byDay.set(day, Math.max(byDay.get(day) ?? 0, r.bpm_achieved!));
    }
    const points = [...byDay]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-CURVE_POINTS)
      .map(([day, bpm]) => ({ day, bpm }));
    if (points.length >= 2) curve = { title: curveSong.title, target: curveSong.target, points };
  }

  // Semaine : minutes depuis lundi, et celles de la semaine passee a la meme date.
  const minutes = rows.reduce((s, r) => s + r.duration_minutes, 0);
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const sameDayLastWeek = shiftDay(lastMonday, weekday);
  let weekMinutes = 0;
  let lastWeek = 0;
  for (const s of allDays) {
    const day = parisDay(s.practiced_at);
    if (day >= monday && day <= today) weekMinutes += s.duration_minutes;
    else if (day >= lastMonday && day <= sameDayLastWeek) lastWeek += s.duration_minutes;
  }
  const sessionInWeek = parisDay(practicedAt) >= monday ? minutes : 0;

  // Serie : avec et sans cette session.
  const days = allDays.map((s) => ({ id: s.id, day: parisDay(s.practiced_at) }));
  const after = computeStreak(days.map((d) => d.day));
  const before = computeStreak(days.filter((d) => !current.has(d.id)).map((d) => d.day));

  const goal = (weekGoalRes.data?.[0]?.target_value as number | null | undefined) ?? null;

  // Le morceau de la prise et de la session de demain.
  const mostPlayed = [...songIds].sort(
    (a, b) =>
      rows.filter((r) => r.song_id === b).reduce((s, r) => s + r.duration_minutes, 0) -
      rows.filter((r) => r.song_id === a).reduce((s, r) => s + r.duration_minutes, 0)
  )[0];
  const takeId = curveSong?.id ?? records.find((r) => r.kind === "song")?.id ?? mostPlayed ?? null;
  /*
   * Le moment de la prise (avant / apres) : d'arrivee si le morceau vient
   * d'etre maitrise, de depart s'il n'en a encore aucune, sinon du record.
   */
  let takeSong: SessionDebrief["takeSong"] = null;
  if (takeId && songs.get(takeId)) {
    const [{ count: takesCount }, { count: masteredNow }] = await Promise.all([
      supabase.from("song_takes").select("id", { count: "exact", head: true }).eq("song_id", takeId),
      supabase
        .from("activities")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("type", "song_mastered")
        .eq("reference_id", takeId)
        .gte("created_at", practicedAt),
    ]);
    takeSong = {
      id: takeId,
      title: songs.get(takeId)!.title,
      bpm: tempos.find((t) => t.id === takeId)?.bpm ?? null,
      moment: (masteredNow ?? 0) > 0 ? "end" : (takesCount ?? 0) === 0 ? "start" : "record",
    };
  }

  const suggestion = pickSuggestion(tempos, songIds.map((id) => songs.get(id)?.title ?? "").filter(Boolean));
  const planSong = takeId ? songs.get(takeId) ?? null : null;
  const planBpm = suggestion.kind === "raise" && planSong && suggestion.title === planSong.title ? suggestion.bpm : null;

  return {
    sessionKey,
    practicedAt,
    minutes,
    songCount: songIds.length,
    exerciseCount: new Set(exercises.map((e) => e.exercise_id ?? e.exercise_name)).size,
    instrument,
    records,
    others,
    curve,
    isPaid: plan.allowed,
    week: { minutes: weekMinutes, added: sessionInWeek, goal, lastWeek },
    streak: { current: after.current, before: before.current, longest: after.longest },
    level,
    goals,
    badge: closestBadge(badgeStatuses ?? []),
    suggestion,
    takeSong,
    plan: {
      title: planSong?.title ?? "",
      minutes: Math.max(5, Math.min(720, Math.round(minutes / 5) * 5 || 5)),
      songId: planSong?.id ?? null,
      songTitle: planSong?.title ?? null,
      songArtist: planSong?.artist ?? null,
      songCover: planSong?.cover_url ?? null,
      bpm: planBpm,
    },
  };
}
