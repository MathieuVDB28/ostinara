import { getPracticeSessions, getPracticeStats, getChartData } from "@/lib/actions/practice";
import { getSongs } from "@/lib/actions/songs";
import { getUserAlbumReviews } from "@/lib/actions/albums";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getUserTierLists } from "@/lib/actions/tier-lists";
import { ProgressView } from "@/components/progress/progress-view";
import { SESSIONS_PER_PAGE } from "@/lib/pagination";
import { getYearRecapAccess } from "@/lib/actions/year-recap";
import { YearRecapProfileLink } from "@/components/year-recap/year-recap-banner";
import { getMyLevels } from "@/lib/level-server";
import { ProfileLevels } from "@/components/level/level-card";
import { getSelfVersus } from "@/lib/actions/self-versus";
import { SelfVersus } from "@/components/progress/self-versus";
import { GoalsBlock } from "@/components/goals/goals-block";
import { getMyGoals } from "@/lib/goals-server";
import { parisDay } from "@/lib/streak";
import { getMySkillMaps } from "@/lib/skill-map-server";
import { ProfileSkillMaps } from "@/components/progress/skill-map-card";

export default async function ProfilProgressionPage() {
  // Une page de journal, pas tout l'historique : la suite se charge a la
  // demande, et `stats.totalSessions` dit combien il en reste.
  const [sessions, stats, songs, chartData, recentAlbums, planCheck, tierLists, recapAccess, levels, selfVersus, skillMaps, goals] = await Promise.all([
    getPracticeSessions(undefined, SESSIONS_PER_PAGE),
    getPracticeStats(),
    getSongs(),
    getChartData(365),
    getUserAlbumReviews(5),
    requirePaidPlan(),
    getUserTierLists(),
    getYearRecapAccess(),
    getMyLevels(),
    getSelfVersus(),
    getMySkillMaps(),
    getMyGoals(),
  ]);

  return (
    <>
      {/* Le bilan de l'annee, a revoir une fois ouvert (28 decembre). */}
      <div className="mb-6">
        <ProfileLevels levels={levels.map((l) => ({ instrument: l.instrument, info: l, breakdown: l.breakdown }))} />
      </div>
      <div className="mb-6">
        <GoalsBlock goals={goals} today={parisDay()} />
      </div>
      <div className="mb-6">
        <ProfileSkillMaps maps={skillMaps} />
      </div>
      {selfVersus && (
        <div className="mb-6">
          <SelfVersus data={selfVersus} />
        </div>
      )}
      {recapAccess?.canOpen && (
        <div className="mb-6">
          <YearRecapProfileLink year={recapAccess.year} />
        </div>
      )}
      <ProgressView
        initialSessions={sessions}
        initialStats={stats}
        songs={songs}
        chartData={chartData}
        recentAlbums={recentAlbums}
        tierLists={tierLists}
        isPaid={planCheck.allowed}
      />
    </>
  );
}
