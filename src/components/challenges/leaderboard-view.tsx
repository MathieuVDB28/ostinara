"use client";

import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { LeaderboardEntry, LeaderboardPeriod } from "@/types";
import { getLeaderboard } from "@/lib/actions/challenges";
import { Icon } from "@/components/ui/icon";
import { SelfVersus } from "@/components/progress/self-versus";
import type { SelfVersus as SelfVersusData } from "@/lib/actions/self-versus";

interface LeaderboardViewProps {
  initialLeaderboard: LeaderboardEntry[];
  /** « Toi contre toi », en troisieme choix a cote de la semaine et du mois. */
  selfVersus?: SelfVersusData | null;
}

export function LeaderboardView({ initialLeaderboard, selfVersus = null }: LeaderboardViewProps) {
  const t = useTranslations("challenges.leaderboard");
  const tc = useTranslations("challenges.card");
  const ts = useTranslations("selfVersus");
  const [period, setPeriod] = useState<LeaderboardPeriod | "self">("week");
  const [leaderboard, setLeaderboard] = useState(initialLeaderboard);
  const [isLoading, setIsLoading] = useState(false);

  const handlePeriodChange = async (newPeriod: LeaderboardPeriod) => {
    setPeriod(newPeriod);
    setIsLoading(true);

    const data = await getLeaderboard(newPeriod);
    setLeaderboard(data);
    setIsLoading(false);
  };

  const formatMinutes = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return tc("hoursMinutes", { h: hours, m: mins });
    }
    return tc("minutes", { m: mins });
  };

  const getRankDisplay = (rank: number) => {
    if (rank === 1) return <span className="text-2xl">🥇</span>;
    if (rank === 2) return <span className="text-2xl">🥈</span>;
    if (rank === 3) return <span className="text-2xl">🥉</span>;
    return (
      <span className="text-lg font-bold text-muted-foreground">{rank}</span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Time filter buttons */}
      <div className="flex gap-2">
        <button
          onClick={() => handlePeriodChange("week")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            period === "week"
              ? "bg-primary text-primary-foreground"
              : "bg-card border border-border text-muted-foreground hover:bg-muted/80"
          }`}
        >
          {t("week")}
        </button>
        <button
          onClick={() => handlePeriodChange("month")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            period === "month"
              ? "bg-primary text-primary-foreground"
              : "bg-card border border-border text-muted-foreground hover:bg-muted/80"
          }`}
        >
          {t("month")}
        </button>
        {selfVersus && (
          <button
            onClick={() => setPeriod("self")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              period === "self"
                ? "bg-primary text-primary-foreground"
                : "bg-card border border-border text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {ts("tab")}
          </button>
        )}
      </div>

      {period === "self" && selfVersus && <SelfVersus data={selfVersus} showTitle={false} />}

      {/* Leaderboard */}
      {period === "self" ? null : isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <Icon name="emoji_events" className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="mb-2 font-semibold">{t("empty")}</h3>
          <p className="text-sm text-muted-foreground">
            {t("emptyHint")}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {leaderboard.map((entry) => (
            <div
              key={entry.user_id}
              className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30"
            >
              {/* Rank medal/number */}
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center">
                {getRankDisplay(entry.rank)}
              </div>

              {/* Avatar */}
              {entry.avatar_url ? (
                <Image
                  src={entry.avatar_url}
                  alt={entry.display_name || entry.username}
                  className="h-12 w-12 flex-shrink-0 rounded-full object-cover"
                  width={48}
                  height={48}
                />
              ) : (
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-lg font-semibold text-muted-foreground">
                  {(entry.display_name || entry.username)[0]?.toUpperCase()}
                </div>
              )}

              {/* Username */}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {entry.display_name || entry.username}
                </p>
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Icon name="play_circle" className="h-4 w-4" />
                    {t("sessions", { count: entry.sessions_count })}
                  </span>
                  <span className="flex items-center gap-1">
                    <Icon name="schedule" className="h-4 w-4" />
                    {formatMinutes(entry.total_minutes)}
                  </span>
                </div>
              </div>

              {/* Trophy icon for top 3 */}
              {entry.rank <= 3 && (
                <Icon name="emoji_events" className="h-6 w-6 text-primary" />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
