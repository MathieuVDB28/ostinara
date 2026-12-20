import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { measure } from "@/lib/weekly-plan-measure";
import { parisDay } from "@/lib/streak";
import { goalProgress, isValidWidgetToken, parisWeek, pickSongOfTheDay } from "@/lib/widget";
import type { PracticeSession, Song, WeeklyGoal } from "@/types";

export const dynamic = "force-dynamic";

const UNAUTHORIZED = () =>
  NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });

/**
 * Source du widget iOS de l'ecran d'accueil. Pas de session : le widget envoie
 * `Authorization: Bearer <WIDGET_TOKEN>`, rattache au compte `WIDGET_USER_ID`.
 *
 * Les defis sont les objectifs du plan de la semaine (`weekly_goals`). Ils ne
 * sont generes qu'a l'ouverture de l'app : tant qu'elle n'a pas ete ouverte
 * dans la semaine, la liste est vide (le widget ne les genere pas).
 */
export async function GET(request: NextRequest) {
  if (!isValidWidgetToken(request.headers.get("authorization"), process.env.WIDGET_TOKEN)) {
    return UNAUTHORIZED();
  }

  const userId = process.env.WIDGET_USER_ID;
  if (!userId) {
    console.error("[widget] WIDGET_USER_ID manquant");
    return NextResponse.json({ error: "misconfigured" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

  const now = new Date();
  const week = parisWeek(now);

  const [goalsResult, sessionsResult, coversResult, toLearnResult] = await Promise.all([
    db.from("weekly_goals").select("*").eq("user_id", userId).eq("week_start", week.start).order("position"),
    db
      .from("practice_sessions")
      .select("song_id, duration_minutes, practiced_at")
      .eq("user_id", userId)
      .gte("practiced_at", week.from.toISOString())
      .lt("practiced_at", week.until.toISOString()),
    db
      .from("covers")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", week.from.toISOString()),
    db.from("songs").select("id, title, artist").eq("user_id", userId).eq("status", "want_to_learn"),
  ]);

  const failed = [goalsResult, sessionsResult, coversResult, toLearnResult].find((result) => result.error);
  if (failed) {
    console.error("[widget]", failed.error);
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }

  const goals = (goalsResult.data ?? []) as WeeklyGoal[];
  const songIds = [...new Set(goals.map((goal) => goal.song_id).filter(Boolean))] as string[];

  // Statut et meilleur tempo des morceaux vises, comme l'ecran du plan.
  const [goalSongsResult, bpmResult] = songIds.length
    ? await Promise.all([
        db.from("songs").select("id, status").in("id", songIds),
        db
          .from("practice_sessions")
          .select("song_id, bpm_achieved")
          .eq("user_id", userId)
          .in("song_id", songIds)
          .not("bpm_achieved", "is", null),
      ])
    : [{ data: [] }, { data: [] }];

  const bestBpm = new Map<string, number>();
  for (const row of (bpmResult.data ?? []) as { song_id: string; bpm_achieved: number }[]) {
    bestBpm.set(row.song_id, Math.max(bestBpm.get(row.song_id) ?? 0, row.bpm_achieved));
  }

  const measureInput = {
    weekSessions: (sessionsResult.data ?? []) as PracticeSession[],
    bestBpm,
    songs: new Map(((goalSongsResult.data ?? []) as Song[]).map((song) => [song.id, song])),
    weekCovers: coversResult.count ?? 0,
  };

  const song = pickSongOfTheDay((toLearnResult.data ?? []) as { id: string; title: string; artist: string | null }[], parisDay(now));

  const body = {
    generatedAt: now.toISOString(),
    week: { start: week.start, end: week.end },
    challenges: goals.map((goal) => {
      const current = measure(goal, measureInput);
      return {
        id: goal.id,
        title: goal.title,
        progress: goalProgress(goal, current),
        done: goal.completed_at !== null || current >= (goal.target_value ?? 1),
      };
    }),
    songOfTheDay: song ? { id: song.id, title: song.title, artist: song.artist ?? "" } : null,
  };

  return NextResponse.json(body, { headers: { "Cache-Control": "private, max-age=300" } });
}
