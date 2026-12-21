import { getPracticeSessions, getPracticeStats, getChartData } from "@/lib/actions/practice";
import { getSongs } from "@/lib/actions/songs";
import { getUserAlbumReviews } from "@/lib/actions/albums";
import { requirePaidPlan } from "@/lib/actions/plan";
import { getUserTierLists } from "@/lib/actions/tier-lists";
import { ProgressView } from "@/components/progress/progress-view";
import { SESSIONS_PER_PAGE } from "@/lib/pagination";
import { getYearRecapAccess } from "@/lib/actions/year-recap";
import { YearRecapProfileLink } from "@/components/year-recap/year-recap-banner";

export default async function ProfilProgressionPage() {
  // Une page de journal, pas tout l'historique : la suite se charge a la
  // demande, et `stats.totalSessions` dit combien il en reste.
  const [sessions, stats, songs, chartData, recentAlbums, planCheck, tierLists, recapAccess] = await Promise.all([
    getPracticeSessions(undefined, SESSIONS_PER_PAGE),
    getPracticeStats(),
    getSongs(),
    getChartData(365),
    getUserAlbumReviews(5),
    requirePaidPlan(),
    getUserTierLists(),
    getYearRecapAccess(),
  ]);

  return (
    <>
      {/* Le bilan de l'annee, a revoir une fois ouvert (28 decembre). */}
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
