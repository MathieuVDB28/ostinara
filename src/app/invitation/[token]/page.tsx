import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { InviteView } from "@/components/invites/invite-view";
import { getMyInstruments } from "@/lib/actions/instruments";
import { getInvite } from "@/lib/actions/invites";
import { siteUrl } from "@/lib/blog/categories";
import { withInvite } from "@/lib/invites";
import { getAuthenticatedUser } from "@/lib/supabase/server";

interface Props {
  params: Promise<{ token: string }>;
}

/** L'apercu dans une conversation. Jamais reference : le lien est un secret. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const [invite, t] = await Promise.all([getInvite(token), getTranslations("invites.page")]);
  const name = invite?.band?.name ?? invite?.inviter?.display_name ?? invite?.inviter?.username;
  const title = name ? `${name} · Ostinara` : "Ostinara";
  const description = t("pitch");
  return {
    metadataBase: new URL(siteUrl()),
    title,
    description,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: { title, description, images: invite?.band?.cover_url ? [{ url: invite.band.cover_url }] : undefined },
  };
}

export default async function InvitationPage({ params }: Props) {
  const { token } = await params;
  const [user, invite] = await Promise.all([getAuthenticatedUser(), getInvite(token)]);

  // Un compte tout neuf choisit d'abord ses instruments : son poste dans le
  // groupe en depend. Il revient ici ensuite.
  if (user && invite?.status === "ok" && (await getMyInstruments()).length === 0) {
    redirect(withInvite("/bienvenue", token));
  }

  return <InviteView token={token} invite={invite} signedIn={Boolean(user)} />;
}
