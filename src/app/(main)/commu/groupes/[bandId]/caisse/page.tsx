import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BandCashView } from "@/components/cash/band-cash-view";
import { getBandCash } from "@/lib/actions/band-cash";
import { getBandConcerts } from "@/lib/actions/band-public";
import { getBand } from "@/lib/actions/bands";
import { bandStatus } from "@/lib/band-access";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export async function generateMetadata() {
  const t = await getTranslations("cash");
  return { title: t("title") };
}

/** La caisse d'un groupe. */
export default async function BandCashPage({ params }: { params: Promise<{ bandId: string }> }) {
  const { bandId } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const [band, cash, concerts] = await Promise.all([getBand(bandId), getBandCash(bandId), getBandConcerts(bandId)]);
  const me = band?.members.find((member) => member.user_id === user.id);
  if (!band || !me) notFound();
  // Des comptes a moitie lus donneraient un solde faux : mieux vaut la page d'erreur.
  if (!cash) throw new Error("band cash unavailable");

  return (
    <BandCashView
      bandId={band.id}
      bandName={band.name}
      cash={cash}
      concerts={[...concerts].reverse().map((concert) => ({ id: concert.id, name: concert.name }))}
      currentUserId={user.id}
      isAdmin={me.role === "owner" || me.role === "admin"}
      readOnly={bandStatus(band) === "read_only"}
    />
  );
}
