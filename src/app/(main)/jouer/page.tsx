import { getMySkillMaps } from "@/lib/skill-map-server";
import { getMyGoals } from "@/lib/goals-server";
import { parisDay } from "@/lib/streak";
import { getMyPaths, getPathSessionItems } from "@/lib/paths/server";
import type { RoutineWithItems } from "@/types";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getSongs } from "@/lib/actions/songs";
import { getExercises } from "@/lib/actions/exercises";
import {
  getAllSongPracticeStats,
  getLastPracticeSession,
  getPracticeCalendar,
  getPracticeSessions,
  getPracticeStats,
} from "@/lib/actions/practice";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getWeeklyPlan } from "@/lib/actions/weekly-plan";
import { getSetlists } from "@/lib/actions/setlists";
import { getRoutines } from "@/lib/actions/routines";
import { getPlannedSessions } from "@/lib/actions/planned-sessions";
import { getAgenda, getCalendarToken } from "@/lib/actions/agenda";
import { getFriends } from "@/lib/actions/friends";
import { hasBandMembership } from "@/lib/actions/rehearsal-logs";
import { PlayView } from "@/components/play/play-view";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("meta.play");
  return { title: t("title"), description: t("description") };
}

export default async function JouerPage({
  searchParams,
}: {
  searchParams: Promise<{ exercise?: string; song?: string; planned?: string; plan?: string; vue?: string; routine?: string; parcours?: string; lecteur?: string; partition?: string }>;
}) {
  const { exercise: initialExerciseId, song: initialSongId, planned: initialPlannedId, plan: planSongId, vue, routine: initialRoutineId, parcours: pathId, lecteur, partition } = await searchParams;
  const user = await getAuthenticatedUser();

  if (!user) {
    return null;
  }

  // Les stats de pratique arrivent en une lecture, pas une par morceau,
  // et elles partent en parallele du reste.
  const [
    songs,
    exercises,
    planCheck,
    songPracticeStats,
    lastSession,
    weeklyPlan,
    practiceStats,
    calendar,
    recentSessions,
    setlists,
    routines,
    hasBand,
    plannedSessions,
    friends,
    agenda,
    calendarToken,
    skillMaps,
    goals,
  ] = await Promise.all([
    getSongs(),
    getExercises(),
    requirePaidPlan(),
    getAllSongPracticeStats(),
    getLastPracticeSession(),
    // Le plan se genere a la premiere ouverture de la semaine : c'est ici
    // que l'app est ouverte, pas dans un cron qui ecrirait pour des
    // comptes dormants.
    getWeeklyPlan(),
    // Le Carnet : les chiffres de Progression remontent la ou l'on decide
    // de jouer, avec 15 semaines de calendrier et les dernieres sessions.
    getPracticeStats(),
    getPracticeCalendar(105),
    getPracticeSessions(undefined, 3),
    getSetlists(),
    getRoutines(),
    hasBandMembership(),
    getPlannedSessions(),
    getFriends(),
    getAgenda(),
    getCalendarToken(),
    getMySkillMaps(),
    getMyGoals(),
  ]);

  // `?parcours=<id>` : la seance du jour d'un parcours guide, chargee comme une routine.
  const pathRoutine = pathId ? await buildPathRoutine(pathId) : null;

  // Le morceau en cours ouvre la page : c'est la raison pour laquelle
  // on ouvre l'app.
  const learningSongs = songs.filter((s) => s.status === "learning");
  const currentFocus = learningSongs[0] ?? null;

  // Le meilleur tempo est deja agrege ci-dessus : le relire session par
  // session etait une requete de plus pour une valeur deja connue.
  const focusBestBpm = currentFocus
    ? songPracticeStats[currentFocus.id]?.bestBpm ?? null
    : null;

  return (
    <PlayView
      songs={songs}
      exercises={exercises}
      songPracticeStats={songPracticeStats}
      currentFocus={currentFocus}
      focusBestBpm={focusBestBpm}
      lastSession={lastSession}
      initialExerciseId={initialExerciseId}
      initialSongId={initialSongId}
      weeklyPlan={weeklyPlan}
      goals={goals}
      today={parisDay()}
      practiceStats={practiceStats}
      calendar={calendar}
      recentSessions={recentSessions}
      setlists={setlists}
      routines={routines}
      hasBand={hasBand}
      plannedSessions={plannedSessions}
      friends={friends.map(({ profile }) => ({
        id: profile.id,
        name: profile.display_name || profile.username,
      }))}
      initialPlannedId={initialPlannedId}
      initialRoutineId={initialRoutineId}
      skillMap={skillMaps[0] ?? null}
      initialPathRoutine={pathRoutine}
      planSongId={planSongId}
      agenda={agenda}
      calendarToken={calendarToken}
      openAgenda={vue === "agenda"}
      userPlan={planCheck.plan}
      isPaid={planCheck.allowed}
      openPlayer={lecteur === "1"}
      openSheets={partition === "1"}
    />
  );
}

/** La seance du jour d'un parcours commence, sous la forme d'une routine (file de Jouer). */
async function buildPathRoutine(pathId: string): Promise<RoutineWithItems | null> {
  const progress = (await getMyPaths()).find((p) => p.pathId === pathId);
  const day = progress?.nextDay;
  if (!progress || !day) return null;
  const items = await getPathSessionItems(pathId, day);
  if (items.length === 0) return null;
  const t = await getTranslations("paths");
  const now = new Date().toISOString();
  const routineId = `path:${pathId}:${day}`;
  return {
    id: routineId,
    user_id: "",
    name: `${t(`catalog.${pathId}.name` as Parameters<typeof t>[0])} · ${t("today", { day, total: progress.total })}`,
    created_at: now,
    updated_at: now,
    song_count: 0,
    exercise_count: items.length,
    items: items.map((item, index) => ({
      id: `${routineId}:${index}`,
      routine_id: routineId,
      position: index,
      item_type: "exercise",
      exercise_id: item.exerciseId,
      exercise_name: item.name,
      exercise_category: item.category,
      bpm: item.bpm,
      duration_seconds: item.minutes * 60,
      created_at: now,
    })),
  };
}
