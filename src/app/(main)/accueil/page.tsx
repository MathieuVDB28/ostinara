import { redirect } from "next/navigation";
import { claimLaunchOffer, getMyPlanGrant, GRANT_REMINDER_DAYS } from "@/lib/plan-grants";
import type { PlanGrant } from "@/types";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { getSongs } from "@/lib/actions/songs";
import {
  getAllSongPracticeStats,
  getLastPracticeSession,
  getPracticeStats,
} from "@/lib/actions/practice";
import { getRoutines } from "@/lib/actions/routines";
import { getHomeProgress } from "@/lib/home-progress";
import { getMyGoals } from "@/lib/goals-server";
import { parisDay } from "@/lib/streak";
import { getMyLevels } from "@/lib/level-server";
import { getTodayPath } from "@/lib/paths/server";
import { getWeeklyPlan } from "@/lib/actions/weekly-plan";
import { getUserAlbumReviews, getWeeklyAlbums } from "@/lib/actions/albums";
import { getFeedActivities } from "@/lib/actions/activities";
import { getCoversFeed } from "@/lib/actions/covers";
import { getPendingRequestsCount } from "@/lib/actions/friends";
import { getPendingChallengesCount } from "@/lib/actions/challenges";
import { getPendingBandInvitations } from "@/lib/actions/bands";
import { getPendingRehearsalConfirmations } from "@/lib/actions/rehearsal-logs";
import { getUpcomingAgenda } from "@/lib/actions/agenda";
import { syncBadges } from "@/lib/badges/sync";
import { getYearRecapAccess } from "@/lib/actions/year-recap";
import { getPeriodRecapBanner } from "@/lib/actions/period-recap";
import { getTranslations } from "next-intl/server";
import { HomeView } from "@/components/home/home-view";

export async function generateMetadata() {
  const t = await getTranslations("home");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

/** Combien d'elements chaque bloc montre : un resume, pas une liste. */
const RECENT_SONGS = 8;
const RECENT_ALBUMS = 8;
const WEEKLY_ALBUMS = 6;
const FEED_ITEMS = 5;
const COVERS = 4;
const UPCOMING = 4;
/** Assez pour couvrir deux jours, et trouver la repete a preparer. */
const SOON = 20;

/** L'encart de l'offre : la premiere semaine, puis la derniere. */
function grantBanner(grant: PlanGrant) {
  const now = Date.now();
  const daysLeft = Math.ceil((new Date(grant.ends_at).getTime() - now) / 86_400_000);
  const ending = daysLeft <= GRANT_REMINDER_DAYS;
  const fresh = now - new Date(grant.starts_at).getTime() < GRANT_REMINDER_DAYS * 86_400_000;
  return ending || fresh ? { ...grant, daysLeft, ending } : null;
}

/**
 * L'accueil : la page d'arrivee de l'app.
 *
 * Un resume de chaque onglet, sans en refaire aucun. Tout ce qui s'y lit
 * existe deja dans une Server Action ; chaque bloc renvoie a la page qui
 * le detaille.
 */
export default async function AccueilPage() {
  const user = await getAuthenticatedUser();

  if (!user) {
    return null;
  }

  // Compte deja connecte quand l'offre est arrivee : il la prend ici, et la page
  // se relit avec son nouveau plan.
  if (await claimLaunchOffer()) redirect("/accueil");

  const supabase = await createClient();

  const [
    { data: profile },
    songs,
    lastSession,
    practiceStats,
    weeklyPlan,
    recentAlbums,
    weeklyAlbums,
    // Le feed et les covers incluent ses propres posts : on en lit un peu
    // plus pour qu'il reste de quoi remplir apres le filtre.
    activities,
    covers,
    pendingFriends,
    pendingChallenges,
    bandInvitations,
    rehearsalConfirmations,
    upcoming,
    badges,
    recapAccess,
    songStats,
    routines,
    levels,
    periodRecap,
    todayPath,
    goals,
    planGrant,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("username, display_name")
      .eq("id", user.id)
      .single(),
    getSongs(),
    getLastPracticeSession(),
    getPracticeStats(),
    getWeeklyPlan(),
    getUserAlbumReviews(RECENT_ALBUMS),
    getWeeklyAlbums(),
    getFeedActivities(FEED_ITEMS * 4),
    getCoversFeed(COVERS * 3),
    getPendingRequestsCount(),
    getPendingChallengesCount(),
    getPendingBandInvitations(),
    getPendingRehearsalConfirmations(),
    getUpcomingAgenda(SOON),
    // Les badges ne s'affichent plus ici (ils sont dans Profil), mais
    // l'accueil verifie toujours ce qui a ete debloque sans action de sa
    // part — un ami qui accepte, un defi gagne a l'echeance — pour que le
    // toast l'annonce.
    syncBadges({ revalidate: false }),
    getYearRecapAccess(),
    getAllSongPracticeStats(),
    getRoutines(),
    getMyLevels(),
    getPeriodRecapBanner(),
    getTodayPath(),
    getMyGoals(),
    getMyPlanGrant(),
  ]);

  const tPaths = await getTranslations("paths");
  // « Ou j'en suis » : la semaine, le mois, le morceau proche du but, la
  // session proposee (lib/home-progress.ts).
  const progress = await getHomeProgress({
    songs,
    songStats,
    weeklyPlan,
    routines,
    badges,
    averageSessionMinutes: practiceStats.averageSessionLength,
    lastSongId: lastSession?.song?.id ?? null,
    todayPath: todayPath
      ? {
          pathId: todayPath.progress.pathId,
          name: tPaths(`catalog.${todayPath.progress.pathId}.name` as Parameters<typeof tPaths>[0]),
          day: todayPath.progress.nextDay ?? 1,
          total: todayPath.progress.total,
          items: todayPath.items,
        }
      : null,
  });

  const recentSongs = [...songs]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, RECENT_SONGS);

  // Les covers ont leur propre bloc : on ne les repete pas dans le feed.
  const friendActivities = activities
    .filter((activity) => activity.user_id !== user.id && activity.type !== "cover_posted")
    .slice(0, FEED_ITEMS);

  const friendCovers = covers.filter((cover) => !cover.isOwn).slice(0, COVERS);

  return (
    <HomeView
      displayName={profile?.display_name || profile?.username || null}
      practiceStats={practiceStats}
      progress={progress}
      goals={goals}
      day={parisDay()}
      level={levels[0] ?? null}
      pending={{
        friends: pendingFriends,
        challenges: pendingChallenges,
        bands: bandInvitations.length,
        rehearsals: rehearsalConfirmations.length,
        nextRehearsalId: rehearsalConfirmations[0]?.rehearsal_id ?? null,
      }}
      upcoming={upcoming.slice(0, UPCOMING)}
      soon={upcoming}
      yearRecap={recapAccess?.showBanner ? recapAccess.year : null}
      periodRecap={periodRecap}
      planGrant={planGrant ? grantBanner(planGrant) : null}
      recentSongs={recentSongs}
      recentAlbums={recentAlbums}
      weeklyAlbums={weeklyAlbums?.albums.slice(0, WEEKLY_ALBUMS) ?? []}
      friendActivities={friendActivities}
      friendCovers={friendCovers}
    />
  );
}
