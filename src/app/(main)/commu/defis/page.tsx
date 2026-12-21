import { getChallenges, getLeaderboard, getPendingChallengesCount } from "@/lib/actions/challenges";
import { getFriends } from "@/lib/actions/friends";
import { getSongs } from "@/lib/actions/songs";
import { getSelfVersus } from "@/lib/actions/self-versus";
import { ChallengesView } from "@/components/challenges/challenges-view";

export default async function CommuDefisPage() {
  const [challenges, leaderboard, pendingCount, friends, songs, selfVersus] = await Promise.all([
    getChallenges(),
    getLeaderboard("week"),
    getPendingChallengesCount(),
    getFriends(),
    getSongs(),
    getSelfVersus(),
  ]);

  return (
    <ChallengesView
      initialChallenges={challenges}
      initialLeaderboard={leaderboard}
      selfVersus={selfVersus}
      pendingCount={pendingCount}
      friends={friends}
      songs={songs}
    />
  );
}
