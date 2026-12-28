import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { getPendingRequestsCount } from "@/lib/actions/friends";
import { getPendingChallengesCount } from "@/lib/actions/challenges";
import { getPendingBandInvitations } from "@/lib/actions/bands";
import { getUnseenBadges } from "@/lib/actions/badges";
import { BadgeToaster } from "@/components/badges/badge-toaster";
import { PlanLimitNotice } from "@/components/subscription/plan-limit-notice";
import { PushNotificationManager, PwaPrompts } from "@/components/pwa";
import { BottomTabBar } from "@/components/layout/bottom-tab-bar";
import { DesktopSidebar } from "@/components/layout/desktop-sidebar";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { PracticeSessionProvider } from "@/components/providers/practice-session-provider";
import { CommandPaletteProvider } from "@/components/search/command-palette";
import { OfflineProvider } from "@/components/offline/offline-provider";
import { NextStepsProvider } from "@/components/next-steps/next-steps-provider";
import { InstrumentsProvider } from "@/components/providers/instruments-provider";
import { ProfilePrivacyProvider } from "@/components/providers/profile-privacy-provider";
import { PROFILE_INSTRUMENTS_SELECT } from "@/lib/instruments";
import { privateRow } from "@/lib/profile-private";
import type { BadgeCounts } from "@/lib/navigation";
import type { ProfileInstrument } from "@/types";

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    redirect("/login");
  }

  // Un badge signale une information qui appelle une action, pas un total :
  // la barre affichait le nombre d'amis (12) la ou il fallait le nombre de
  // demandes en attente (0).
  const [
    { data: profile },
    pendingFriends,
    pendingChallenges,
    bandInvitations,
    unseenBadges,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select(`username, display_name, avatar_url, is_private, ${PROFILE_INSTRUMENTS_SELECT}, private:profile_private(locale)`)
      .eq("id", user.id)
      .single(),
    getPendingRequestsCount(),
    getPendingChallengesCount(),
    getPendingBandInvitations(),
    // Les badges debloques depuis la derniere page : le toast les annonce.
    getUnseenBadges(),
  ]);

  // Pas encore d'instrument (nouveau compte, ou compte d'avant le choix) :
  // on le demande une fois, il decide des exercices et des outils.
  if (profile && profile.instruments?.length === 0) {
    redirect("/bienvenue");
  }

  // Comptes d'avant le choix de langue : on garde celle de la session,
  // pour que push et rappels partent dans la langue de l'app.
  if (profile && !privateRow(profile.private)?.locale) {
    await supabase.from("profile_private").update({ locale: await getLocale() }).eq("user_id", user.id);
  }

  const badges: BadgeCounts = {
    friends: pendingFriends,
    challenges: pendingChallenges,
    bands: bandInvitations.length,
  };

  const userInfo = {
    displayName: profile?.display_name || profile?.username || "User",
    initial:
      profile?.display_name?.[0]?.toUpperCase() ||
      user.email?.[0]?.toUpperCase() ||
      "U",
    email: user.email || "",
    avatarUrl: profile?.avatar_url,
  };

  return (
    /*
      Le hors-ligne enveloppe tout le reste.

      Il garde une copie de la bibliotheque et du journal, et met en file
      les sessions enregistrees sans reseau. PracticeSessionProvider vit
      dessous parce que sa modale d'enregistrement passe par lui pour
      ecrire : c'est le seul endroit de l'app ou l'on perd quelque chose
      quand le reseau manque.
    */
    <InstrumentsProvider instruments={(profile?.instruments ?? []) as ProfileInstrument[]}>
    <ProfilePrivacyProvider isPrivate={profile?.is_private !== false}>
    <OfflineProvider userId={user.id}>
    {/* Les ponts entre features (« et maintenant ? ») : au-dessus du chrono,
        parce que la fin de session est l'un des moments qui les ouvrent. */}
    <NextStepsProvider>
    {/* Le chrono de session vit au-dessus des pages : il survit a la
        navigation, et la barre qui permet de l'arreter aussi. */}
    <PracticeSessionProvider>
      {/*
        La palette enveloppe la sidebar : c'est de la qu'on l'ouvre a la
        souris, et son raccourci cmd-K doit valoir sur toutes les pages.
      */}
      <CommandPaletteProvider>
        <div className="flex min-h-screen">
          <NavigationProgress />

          <BottomTabBar badges={badges} />

          <DesktopSidebar badges={badges} userInfo={userInfo} />

          <main className="w-full min-w-0 flex-1 overflow-x-hidden p-4 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:ml-64 lg:p-8 lg:pb-8">
            <PwaPrompts />
            {children}
          </main>

          <PlanLimitNotice />
          <BadgeToaster unseen={unseenBadges} />

          <PushNotificationManager userId={user.id} />
        </div>
      </CommandPaletteProvider>
    </PracticeSessionProvider>
    </NextStepsProvider>
    </OfflineProvider>
    </ProfilePrivacyProvider>
    </InstrumentsProvider>
  );
}
