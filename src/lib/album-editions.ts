import type { SupabaseClient } from "@supabase/supabase-js";
import { normalize } from "@/lib/services/deezer";

/**
 * Les editions d'un meme album.
 *
 * La discographie d'un artiste ne garde qu'une edition par album
 * (`getArtistAlbums`, cle `normalize`). Une note peut porter sur une autre :
 * « Master Of Puppets (Deluxe Box Set / Remastered) » quand la page montre
 * « Master Of Puppets (Remastered) ». On la ramene sur l'album affiche par
 * la meme cle, pour que « Écouté », le classement et les moyennes de la
 * commu la comptent.
 */

/** L'artiste figure comme un nom entier (« Slash feat. Myles Kennedy » compte pour Slash). */
export function artistMatches(value: unknown, artistName: string): boolean {
  const target = artistName.trim().toLowerCase();
  return String(value ?? "")
    .split(/\s*(?:,|&|\/\/|\bfeat\.?|\bft\.?|\bwith\b)\s*/i)
    .some((name) => name.trim().toLowerCase() === target);
}

/** L'album de la discographie d'une note : meme identifiant, sinon meme titre sans l'edition. */
export function discographyMatcher(albums: { id: string; name: string }[]) {
  const ids = new Set(albums.map((album) => album.id));
  const byKey = new Map<string, string>();
  for (const album of albums) {
    const key = normalize(album.name);
    if (key && !byKey.has(key)) byKey.set(key, album.id);
  }
  return (review: { deezer_id?: string | null; album_name?: string | null }): string | null => {
    if (review.deezer_id && ids.has(review.deezer_id)) return review.deezer_id;
    const key = normalize(review.album_name ?? "");
    return (key && byKey.get(key)) || null;
  };
}

export interface ArtistReviewRow {
  id: string;
  user_id: string;
  deezer_id: string | null;
  album_name: string;
  artist_name: string;
  rating: number;
  updated_at: string;
  /** L'album de la discographie auquel la note se rapporte. */
  album_id: string;
  /** La note porte sur l'edition affichee, pas sur une autre. */
  exact: boolean;
}

/**
 * Les notes qui se rapportent a la discographie d'un artiste : celles des
 * albums affiches, et celles d'une autre edition (meme artiste, meme titre).
 * Une seule par personne et par album : l'edition affichee d'abord, sinon
 * la note la plus recente.
 *
 * `user` restreint aux notes d'une personne (`eq`) ou les exclut (`neq`) ;
 * le client decide du reste (RLS, ou service role pour les agregats).
 */
export async function fetchArtistReviews(
  supabase: SupabaseClient,
  artist: { name: string; albums: { id: string; name: string }[] },
  user?: { eq?: string; neq?: string }
): Promise<ArtistReviewRow[]> {
  const ids = artist.albums.map((album) => album.id);
  if (ids.length === 0) return [];
  const columns = "id, user_id, deezer_id, album_name, artist_name, rating, updated_at";
  const pattern = `%${artist.name.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

  const scoped = () => {
    let query = supabase.from("album_reviews").select(columns);
    if (user?.eq) query = query.eq("user_id", user.eq);
    if (user?.neq) query = query.neq("user_id", user.neq);
    return query;
  };

  const [byId, byArtist] = await Promise.all([
    scoped().in("deezer_id", ids),
    // Sans nom d'artiste, pas de rapprochement par le titre.
    artist.name.trim()
      ? scoped().ilike("artist_name", pattern).limit(5000)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (byId.error) console.error("Error fetching artist reviews by album:", byId.error);
  if (byArtist.error) console.error("Error fetching artist reviews by name:", byArtist.error);

  const match = discographyMatcher(artist.albums);
  const rows = new Map<string, ArtistReviewRow>();
  for (const row of [...(byId.data ?? []), ...(byArtist.data ?? [])] as Omit<ArtistReviewRow, "album_id" | "exact">[]) {
    if (rows.has(row.id)) continue;
    const exact = !!row.deezer_id && ids.includes(row.deezer_id);
    // Par le nom : seulement si l'artiste est bien le sien.
    if (!exact && !artistMatches(row.artist_name, artist.name)) continue;
    const albumId = match(row);
    if (albumId) rows.set(row.id, { ...row, album_id: albumId, exact });
  }

  // Une note par personne et par album.
  const kept = new Map<string, ArtistReviewRow>();
  for (const row of rows.values()) {
    const key = `${row.user_id}:${row.album_id}`;
    const current = kept.get(key);
    if (
      !current ||
      (row.exact && !current.exact) ||
      (row.exact === current.exact && row.updated_at > current.updated_at)
    ) {
      kept.set(key, row);
    }
  }
  return [...kept.values()];
}
