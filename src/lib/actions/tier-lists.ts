"use server";

import { revalidatePath } from "next/cache";
import { tErr } from "@/i18n/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { getArtistAlbums } from "@/lib/services/deezer";
import { discographyMatcher, fetchArtistReviews } from "@/lib/album-editions";
import {
  personalPlacements,
  sanitizePlacements,
  type TierPlacement,
} from "@/lib/tier-list";

/**
 * Tier list des albums d'un artiste (cf. migration 20261207_artist_tier_lists).
 *
 * Tout se lit sous RLS : son classement et ses notes, ceux de ses amis.
 * Le classement de la commu se calcule a l'affichage depuis
 * `getArtistCommunityStats` (agregats du service role).
 *
 * Les albums d'un classement sont ceux de la discographie affichee ; une
 * note d'une autre edition du meme album y compte (`fetchArtistReviews`).
 * En base, chaque album garde aussi son titre et sa pochette (`name`,
 * `cover_url`) : le profil retrouve ainsi la note, quelle que soit
 * l'edition, sans redemander la discographie a Deezer.
 */

interface StoredPlacement extends TierPlacement {
  name: string;
  cover_url: string | null;
}

/** Les albums tels qu'ils sont gardes en base, titre et pochette compris. */
function storedPlacements(input: unknown): StoredPlacement[] {
  const placements = sanitizePlacements(input) ?? [];
  const raw = new Map(
    (Array.isArray(input) ? input : []).map((item) => [String((item as { id?: unknown })?.id), item as Record<string, unknown>])
  );
  return placements.map((p) => ({
    ...p,
    name: typeof raw.get(p.id)?.name === "string" ? (raw.get(p.id)!.name as string) : "",
    cover_url: typeof raw.get(p.id)?.cover_url === "string" ? (raw.get(p.id)!.cover_url as string) : null,
  }));
}

export interface TierListPerson {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface FriendTierList {
  person: TierListPerson;
  /** Ses notes des albums de l'artiste : identifiant Deezer -> note sur 10. */
  ratings: Record<string, number>;
  /** Son classement ajuste, ou null s'il suit ses notes. */
  saved: TierPlacement[] | null;
}

export interface ArtistTierLists {
  /** Mon classement ajuste, ou null s'il suit mes notes. */
  mySaved: TierPlacement[] | null;
  myUpdatedAt: string | null;
  /** Les amis qui ont note au moins un album de l'artiste. */
  friends: FriendTierList[];
}

/** Ce que la page d'un artiste montre des classements. */
export async function getArtistTierLists(
  artist: { id: string; name: string },
  albums: { id: string; name: string }[]
): Promise<ArtistTierLists> {
  const empty: ArtistTierLists = { mySaved: null, myUpdatedAt: null, friends: [] };
  const user = await getAuthenticatedUser();
  if (!user || albums.length === 0) return empty;
  const supabase = await createClient();

  const [listsResult, friendReviews] = await Promise.all([
    supabase
      .from("artist_tier_lists")
      .select("user_id, placements, updated_at")
      .eq("artist_deezer_id", artist.id),
    // Les notes des amis (RLS) sur la discographie, toutes editions.
    fetchArtistReviews(supabase, { name: artist.name, albums }, { neq: user.id }),
  ]);

  if (listsResult.error) console.error("Error fetching tier lists:", listsResult.error);

  const savedBy = new Map<string, { placements: TierPlacement[] | null; updated_at: string }>();
  for (const row of listsResult.data ?? []) {
    savedBy.set(row.user_id as string, {
      placements: sanitizePlacements(row.placements),
      updated_at: row.updated_at as string,
    });
  }

  const ratingsBy = new Map<string, Record<string, number>>();
  for (const row of friendReviews) {
    const ratings = ratingsBy.get(row.user_id) ?? {};
    ratings[row.album_id] = row.rating;
    ratingsBy.set(row.user_id, ratings);
  }

  const friendIds = [...ratingsBy.keys()];
  let friends: FriendTierList[] = [];
  if (friendIds.length > 0) {
    const { data: profiles, error } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .in("id", friendIds);
    if (error) console.error("Error fetching tier list profiles:", error);

    friends = (profiles ?? [])
      .map((person) => ({
        person: person as TierListPerson,
        ratings: ratingsBy.get(person.id as string) ?? {},
        saved: savedBy.get(person.id as string)?.placements ?? null,
      }))
      // Ceux qui ont ecoute le plus d'albums de l'artiste d'abord.
      .sort((a, b) => Object.keys(b.ratings).length - Object.keys(a.ratings).length);
  }

  const mine = savedBy.get(user.id);
  return {
    mySaved: mine?.placements ?? null,
    myUpdatedAt: mine?.updated_at ?? null,
    friends,
  };
}

interface SaveTierListInput {
  artist: { id: string; name: string; picture_url?: string | null };
  placements: TierPlacement[];
}

/**
 * Enregistre son classement ajuste. Seuls les albums qu'on a notes y
 * entrent ; la premiere fois, l'activite `artist_ranked` part dans le feed
 * des amis (sans push), ensuite elle se met a jour.
 */
export async function saveArtistTierList(
  input: SaveTierListInput
): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const placements = sanitizePlacements(input.placements);
  const artistId = String(input.artist?.id ?? "").trim();
  const artistName = String(input.artist?.name ?? "").trim().slice(0, 200);
  if (!placements || !artistId || artistId.length > 32 || !artistName) {
    return { success: false, error: await tErr("saveFailed") };
  }

  const supabase = await createClient();

  // Seulement les albums notes de la discographie, toutes editions : la
  // discographie vient de Deezer (en cache), pas du navigateur.
  const albums = await getArtistAlbums(artistId, { name: artistName });
  const albumOf = new Map(albums.map((album) => [album.id, album]));
  const reviews = await fetchArtistReviews(supabase, { name: artistName, albums }, { eq: user.id });
  const rated = new Set(reviews.map((row) => row.album_id));
  const kept: StoredPlacement[] = placements
    .filter((p) => rated.has(p.id) && albumOf.has(p.id))
    .map((p) => ({
      ...p,
      name: albumOf.get(p.id)!.name,
      cover_url: albumOf.get(p.id)!.images[0]?.url ?? null,
    }));

  const { data: saved, error } = await supabase
    .from("artist_tier_lists")
    .upsert(
      {
        user_id: user.id,
        artist_deezer_id: artistId,
        artist_name: artistName,
        artist_picture_url: input.artist.picture_url || null,
        placements: kept,
      },
      { onConflict: "user_id,artist_deezer_id" }
    )
    .select("id")
    .single();

  if (error || !saved) {
    console.error("Error saving tier list:", error);
    return { success: false, error: await tErr("saveFailed") };
  }

  const metadata = {
    artist_deezer_id: artistId,
    artist_name: artistName,
    artist_picture_url: input.artist.picture_url || null,
    album_count: kept.length,
    // Le haut du classement, pour la carte du feed.
    top: kept.slice(0, 5),
  };

  const { data: existing } = await supabase
    .from("activities")
    .select("id")
    .eq("user_id", user.id)
    .eq("type", "artist_ranked")
    .eq("reference_id", saved.id)
    .maybeSingle();

  const activity = existing
    ? await supabase.from("activities").update({ metadata }).eq("id", existing.id)
    : await supabase.from("activities").insert({
        user_id: user.id,
        type: "artist_ranked",
        reference_id: saved.id,
        metadata,
      });
  // Le classement est enregistre : une activite manquee ne le fait pas echouer.
  if (activity.error) console.error("Error writing tier list activity:", activity.error);

  revalidatePath(`/artists/${artistId}`);
  revalidatePath("/profil");
  revalidatePath("/feed");
  return { success: true };
}

/** Revenir a ses notes : le classement ajuste et son activite disparaissent. */
export async function resetArtistTierList(
  artistId: string
): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();

  const { data: deleted, error } = await supabase
    .from("artist_tier_lists")
    .delete()
    .eq("user_id", user.id)
    .eq("artist_deezer_id", artistId)
    .select("id");

  if (error) {
    console.error("Error resetting tier list:", error);
    return { success: false, error: await tErr("deleteFailed") };
  }

  const ids = (deleted ?? []).map((row) => row.id as string);
  if (ids.length > 0) {
    await supabase
      .from("activities")
      .delete()
      .eq("user_id", user.id)
      .eq("type", "artist_ranked")
      .in("reference_id", ids);
  }

  revalidatePath(`/artists/${artistId}`);
  revalidatePath("/profil");
  revalidatePath("/feed");
  return { success: true };
}

export interface ProfileTierListAlbum {
  id: string;
  tier: TierPlacement["tier"];
  name: string;
  cover_url: string | null;
}

export interface ProfileTierList {
  artist_deezer_id: string;
  artist_name: string;
  artist_picture_url: string | null;
  updated_at: string;
  albums: ProfileTierListAlbum[];
}

/**
 * Les classements enregistres d'une personne (soi, ou un ami : RLS), du
 * plus recent au plus ancien. Les albums viennent de ses notes ; un album
 * qui n'est plus note sort du classement.
 */
export async function getUserTierLists(userId?: string): Promise<ProfileTierList[]> {
  const user = await getAuthenticatedUser();
  if (!user) return [];
  const ownerId = userId ?? user.id;
  const supabase = await createClient();

  const { data: lists, error } = await supabase
    .from("artist_tier_lists")
    .select("artist_deezer_id, artist_name, artist_picture_url, placements, updated_at")
    .eq("user_id", ownerId)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Error fetching user tier lists:", error);
    return [];
  }
  if (!lists || lists.length === 0) return [];

  const placementsOf = new Map(
    lists.map((list) => [list.artist_deezer_id as string, storedPlacements(list.placements)])
  );
  const albumIds = [...new Set([...placementsOf.values()].flat().map((p) => p.id))];
  const artistNames = [...new Set(lists.map((list) => list.artist_name as string))];

  // Ses notes : l'edition classee, ou une autre du meme album et du meme artiste.
  const [byId, byArtist] = await Promise.all([
    albumIds.length
      ? supabase
          .from("album_reviews")
          .select("id, deezer_id, album_name, artist_name, rating")
          .eq("user_id", ownerId)
          .in("deezer_id", albumIds)
      : Promise.resolve({ data: [] }),
    supabase
      .from("album_reviews")
      .select("id, deezer_id, album_name, artist_name, rating")
      .eq("user_id", ownerId)
      .in("artist_name", artistNames),
  ]);
  const reviews = [...(byId.data ?? []), ...(byArtist.data ?? [])] as {
    deezer_id: string | null;
    album_name: string;
    artist_name: string;
    rating: number;
  }[];

  return lists
    .map((list) => {
      const saved = placementsOf.get(list.artist_deezer_id as string) ?? [];
      const match = discographyMatcher(saved.filter((p) => p.name).map((p) => ({ id: p.id, name: p.name })));
      const savedIds = new Set(saved.map((p) => p.id));
      const ratings: Record<string, number> = {};
      for (const review of reviews) {
        const id =
          review.deezer_id && savedIds.has(review.deezer_id)
            ? review.deezer_id
            : review.artist_name === list.artist_name
              ? match(review)
              : null;
        if (id && !(id in ratings)) ratings[id] = review.rating;
      }
      const info = new Map(saved.map((p) => [p.id, p]));
      return {
        artist_deezer_id: list.artist_deezer_id as string,
        artist_name: list.artist_name as string,
        artist_picture_url: (list.artist_picture_url as string | null) ?? null,
        updated_at: list.updated_at as string,
        albums: personalPlacements(ratings, saved).map((p) => ({
          id: p.id,
          tier: p.tier,
          name: info.get(p.id)?.name ?? "",
          cover_url: info.get(p.id)?.cover_url ?? null,
        })),
      };
    })
    .filter((list) => list.albums.length > 0);
}
