import { redirect } from "next/navigation";
import { invitePath, toInviteToken } from "@/lib/invites";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getMyInstrumentLimit, getMyInstruments } from "@/lib/actions/instruments";
import { WelcomeInstruments } from "./welcome-instruments";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("meta.welcome");
  return { title: t("title") };
}

export default async function BienvenuePage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  // Venu d'un lien d'invitation (URL, ou garde sur le compte a l'inscription).
  const invite = toInviteToken((await searchParams).invite) ?? toInviteToken(user.user_metadata?.invite);
  const next = invite ? invitePath(invite) : "/accueil";

  // Deja choisi : rien a faire ici, les reglages servent a changer.
  const instruments = await getMyInstruments();
  if (instruments.length > 0) redirect(next);

  return <WelcomeInstruments limit={await getMyInstrumentLimit()} next={next} />;
}
