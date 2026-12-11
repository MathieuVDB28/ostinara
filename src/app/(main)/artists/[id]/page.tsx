import { notFound } from "next/navigation";
import { getArtistDetails, getArtistAlbums } from "@/lib/services/deezer";
import { getArtistCommunityStats, getArtistLibraryContext } from "@/lib/actions/albums";
import { ArtistDetailView } from "@/components/albums/artist-detail-view";
import { ArtistEncyclopediaSection } from "@/components/albums/encyclopedia";
import { getArtistTierLists } from "@/lib/actions/tier-lists";

interface Props {
  params: Promise<{ id: string }>;
  /** `?classement=commu|moi|<pseudo>` : le classement ouvert d'emblee (lien du feed, d'un profil). */
  searchParams: Promise<{ classement?: string }>;
}

export default async function ArtistDetailPage({ params, searchParams }: Props) {
  const [{ id }, { classement }] = await Promise.all([params, searchParams]);

  const artist = await getArtistDetails(id);
  if (!artist) notFound();

  const albums = await getArtistAlbums(id, artist);

  // Les notes d'une autre edition (Deluxe, Remastered…) comptent pour l'album affiche.
  const discography = albums.filter((a) => a.id).map((a) => ({ id: a.id, name: a.name }));
  const [communityStats, library, tierLists] = await Promise.all([
    getArtistCommunityStats(artist.name, discography),
    // Ce qu'on joue et ecoute deja de l'artiste : la page part de la.
    getArtistLibraryContext(artist.name, discography),
    getArtistTierLists({ id, name: artist.name }, discography),
  ]);

  return (
    <ArtistDetailView
      artist={artist}
      albums={albums}
      communityStats={communityStats}
      library={library}
      tierLists={tierLists}
      initialTierView={classement}
      encyclopedia={<ArtistEncyclopediaSection artist={artist} />}
    />
  );
}
