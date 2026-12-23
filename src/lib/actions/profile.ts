"use server";

import { PUBLIC_PROFILE_COLUMNS } from "@/lib/public-profile";
import { computeStreak, mondayOf, parisDay } from "@/lib/streak";
import { PUBLIC_GEAR_COLUMNS } from "@/lib/gear-columns";
import { signCoverMedia } from "@/lib/storage/cover-media";
import { PROFILE_PRIVATE_SELECT, privateRow } from "@/lib/profile-private";
import { tErr } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { one, type Joined } from "@/lib/supabase/joins";
import { PROFILE_INSTRUMENTS_SELECT } from "@/lib/instruments";
import type {
  UserProfile,
  PublicProfile,
  UpdateProfileInput,
  SetFavoriteSongInput,
  SetFavoriteAlbumInput,
  Profile,
  ProfilePrivate,
  FavoriteSong,
  FavoriteAlbum,
  FavoriteGear,
  PublicGearItem,
  GearWishlistItem,
  ProfileForumTopic,
  ShowcaseFavoriteSong,
  Song,
  WishlistSong,
  PlaylistWithSongs,
  AlbumReview,
  CoverWithSong,
} from "@/types";
import { blockedEitherWay } from "@/lib/blocks";

type PlaylistRow = Omit<PlaylistWithSongs, "songs" | "song_count"> & {
  playlist_songs: { position: number; song: Song | Song[] | null }[] | null;
};

/**
 * Upload un avatar pour l'utilisateur connecté
 * @param file - Le fichier image à uploader
 * @returns L'URL publique de l'avatar ou une erreur
 */
export async function uploadAvatar(formData: FormData): Promise<{ success: boolean; url?: string; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  const file = formData.get("avatar") as File;
  if (!file) {
    return { success: false, error: await tErr("noFile") };
  }

  // Vérifier le type de fichier
  if (!file.type.startsWith("image/")) {
    return { success: false, error: await tErr("fileMustBeImage") };
  }

  // Vérifier la taille (max 2MB)
  if (file.size > 2 * 1024 * 1024) {
    return { success: false, error: await tErr("imageTooLarge") };
  }

  // Nom du fichier : userId/avatar-<horodatage>.ext. Un nom fixe gardait la
  // meme URL publique d'un envoi a l'autre : le cache (CDN Supabase et
  // navigateur, 1 h) continuait de montrer l'ancienne photo.
  const fileExt = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const fileName = `${user.id}/avatar-${Date.now()}.${fileExt}`;

  // Supprimer l'ancien avatar s'il existe
  const { data: existingFiles } = await supabase.storage
    .from("avatars")
    .list(user.id);

  if (existingFiles && existingFiles.length > 0) {
    await supabase.storage
      .from("avatars")
      .remove(existingFiles.map(f => `${user.id}/${f.name}`));
  }

  // Upload du nouveau fichier
  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(fileName, file, {
      cacheControl: "3600",
      upsert: true,
    });

  if (uploadError) {
    console.error("Upload error:", uploadError);
    return { success: false, error: await tErr("uploadFailed", { message: uploadError.message }) };
  }

  // Récupérer l'URL publique
  const { data: { publicUrl } } = supabase.storage
    .from("avatars")
    .getPublicUrl(fileName);

  // Mettre à jour le profil avec la nouvelle URL
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ avatar_url: publicUrl })
    .eq("id", user.id);

  if (updateError) {
    console.error("Profile update error:", updateError);
    return { success: false, error: await tErr("profileUpdateFailed") };
  }

  revalidatePath("/profile");
  revalidatePath("/profil");
  revalidatePath("/profile/edit");
  revalidatePath("/", "layout");

  return { success: true, url: publicUrl };
}

/**
 * Récupère le profil complet de l'utilisateur connecté
 * Inclut : profil, favoris (morceaux + albums), stats
 */
export async function getMyProfile(): Promise<UserProfile | null> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) return null;

  // Récupérer le profil, et sa partie privee (abonnement, langue, rappels)
  const { data: row } = await supabase
    .from("profiles")
    .select(`*, ${PROFILE_INSTRUMENTS_SELECT}, ${PROFILE_PRIVATE_SELECT}`)
    .eq("id", user.id)
    .single();

  if (!row) return null;
  const { private: privateData, ...profile } = row as Profile & { private: ProfilePrivate | ProfilePrivate[] | null };

  // Récupérer les morceaux favoris avec leurs données complètes
  const { data: favoriteSongs } = await supabase
    .from("favorite_songs")
    .select(`
      id,
      user_id,
      song_id,
      position,
      created_at,
      song:songs!song_id(*)
    `)
    .eq("user_id", user.id)
    .order("position");

  // Récupérer les albums favoris
  const { data: favoriteAlbums } = await supabase
    .from("favorite_albums")
    .select("*")
    .eq("user_id", user.id)
    .order("position");

  // Récupérer le matériel favori
  const { data: favoriteGear } = await supabase
    .from("favorite_gear")
    .select(`
      id,
      user_id,
      gear_id,
      position,
      created_at,
      gear:gear_items!gear_id(${PUBLIC_GEAR_COLUMNS})
    `)
    .eq("user_id", user.id)
    .order("position");

  // Calculer les stats en parallèle
  const [songsCount, masteredCount, coversCount, friendsCount] = await Promise.all([
    supabase.from("songs").select("*", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("songs").select("*", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "mastered"),
    supabase.from("covers").select("*", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("friendships").select("*", { count: "exact", head: true }).eq("status", "accepted").or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
  ]);

  // Mapper les favorite songs pour convertir song de tableau à objet
  const mappedFavoriteSongs = ((favoriteSongs || []) as Joined<FavoriteSong, "song">[]).map((fs) => ({
    ...fs,
    song: one(fs.song),
  }));

  // Mapper les favorite gear pour convertir gear de tableau à objet
  const mappedFavoriteGear = ((favoriteGear || []) as Joined<FavoriteGear, "gear">[]).map((fg) => ({
    ...fg,
    gear: one(fg.gear),
  }));

  return {
    ...(profile as Profile),
    ...privateRow(privateData),
    favorite_songs: mappedFavoriteSongs as FavoriteSong[],
    favorite_albums: (favoriteAlbums || []) as FavoriteAlbum[],
    favorite_gear: mappedFavoriteGear as FavoriteGear[],
    stats: {
      totalSongs: songsCount.count || 0,
      masteredSongs: masteredCount.count || 0,
      totalCovers: coversCount.count || 0,
      friendsCount: friendsCount.count || 0,
    },
  };
}

/**
 * Récupère un profil public avec logique de confidentialité
 * @param userId - ID de l'utilisateur dont on veut voir le profil
 * @returns PublicProfile avec données conditionnelles selon is_private et amitié
 */
export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  // Récupérer le profil de base : ses colonnes publiques seulement, meme
  // pour soi (la page est celle que voient les autres)
  const { data: profile } = await supabase
    .from("profiles")
    .select(`${PUBLIC_PROFILE_COLUMNS}, ${PROFILE_INSTRUMENTS_SELECT}`)
    .eq("id", userId)
    .single();

  if (!profile) return null;

  const isOwner = user?.id === userId;

  // Bloque par cette personne : son profil n'existe pas pour moi. Si c'est moi
  // qui bloque, il s'ouvre, avec de quoi debloquer.
  let iBlocked = false;
  if (user && !isOwner && (await blockedEitherWay(user.id)).has(userId)) {
    const { count } = await supabase
      .from("user_blocks")
      .select("blocked_id", { count: "exact", head: true })
      .eq("blocker_id", user.id)
      .eq("blocked_id", userId);
    if (!count) return null;
    iBlocked = true;
  }

  // Vérifier le statut d'amitié
  let isFriend = false;
  let friendshipStatus: 'none' | 'self' | 'pending' | 'accepted' | 'blocked' = 'none';
  let friendshipId: string | null = null;
  let requestIncoming = false;

  if (user && !isOwner) {
    const { data: friendship } = await supabase
      .from("friendships")
      .select("id, status, requester_id")
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${userId}),and(requester_id.eq.${userId},addressee_id.eq.${user.id})`)
      .maybeSingle();

    if (friendship) {
      friendshipStatus = friendship.status;
      isFriend = friendship.status === 'accepted';
      friendshipId = friendship.id;
      requestIncoming = friendship.requester_id === userId;
    }
  } else if (isOwner) {
    friendshipStatus = 'self';
  }
  if (iBlocked) friendshipStatus = 'blocked';

  // La vitrine (favoris, matos et covers publics, chiffres de pratique,
  // forum) : amis, ou tout le monde si le profil est public. La biblio,
  // les albums notes, la wishlist et les playlists : entre amis seulement
  // (c'est aussi ce que la RLS laisse lire).
  const canViewPrivateContent = isOwner || !profile.is_private || isFriend;
  const canViewLibrary = isOwner || isFriend;

  // Initialiser les données conditionnelles
  let favoriteSongs: ShowcaseFavoriteSong[] | null = null;
  let favoriteAlbums: FavoriteAlbum[] | null = null;
  let favoriteGearItems: FavoriteGear[] | null = null;
  let gearItems: PublicGearItem[] | null = null;
  let forumTopics: ProfileForumTopic[] = [];
  let gearWishlist: GearWishlistItem[] | null = null;
  let recentSongs: Song[] | null = null;
  let allSongs: Song[] | null = null;
  let wishlist: WishlistSong[] | null = null;
  let playlists: PlaylistWithSongs[] | null = null;
  let albumReviews: AlbumReview[] | null = null;
  let practiceStats = null;
  let totalSongs: number | null = null;
  let masteredSongs: number | null = null;
  let totalAlbumReviews = 0;

  if (canViewPrivateContent) {
    const SKIPPED = { data: null, count: null, error: null };
    const [
      favSongsData,
      favAlbumsData,
      favGearData,
      gearItemsData,
      allSongsData,
      recentSongsData,
      songsCountData,
      masteredCountData,
      wishlistData,
      playlistsData,
      albumReviewsData,
      sessionsData,
      forumTopicsData,
      gearWishlistData,
    ] = await Promise.all([
      // Le morceau lui-meme n'est lisible qu'entre amis : la RPC n'en rend
      // que ce que la vitrine affiche.
      supabase.rpc("get_profile_favorite_songs", { p_user_id: userId }),
      supabase
        .from("favorite_albums")
        .select("*")
        .eq("user_id", userId)
        .order("position"),
      supabase
        .from("favorite_gear")
        .select(`id, user_id, gear_id, position, created_at, gear:gear_items!gear_id(${PUBLIC_GEAR_COLUMNS})`)
        .eq("user_id", userId)
        .order("position"),
      supabase
        .from("gear_items")
        .select(PUBLIC_GEAR_COLUMNS)
        .eq("user_id", userId)
        .in("visibility", isOwner ? ["private", "friends", "public"] : isFriend ? ["friends", "public"] : ["public"])
        .order("created_at", { ascending: false }),
      canViewLibrary
        ? supabase.from("songs").select("*").eq("user_id", userId).order("created_at", { ascending: false })
        : SKIPPED,
      canViewLibrary
        ? supabase.from("songs").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(6)
        : SKIPPED,
      canViewLibrary
        ? supabase.from("songs").select("*", { count: "exact", head: true }).eq("user_id", userId)
        : SKIPPED,
      canViewLibrary
        ? supabase.from("songs").select("*", { count: "exact", head: true }).eq("user_id", userId).eq("status", "mastered")
        : SKIPPED,
      canViewLibrary
        ? supabase.from("wishlist_songs").select("*").eq("user_id", userId).order("created_at", { ascending: false })
        : SKIPPED,
      canViewLibrary
        ? supabase
            .from("playlists")
            .select(`*, playlist_songs(*, song:songs(*))`)
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
        : SKIPPED,
      canViewLibrary
        ? supabase.from("album_reviews").select("*").eq("user_id", userId).order("created_at", { ascending: false })
        : SKIPPED,
      // Les sessions ne sont lisibles que par leur proprietaire : pour les
      // chiffres, la date et la duree de chacune, et rien d'autre.
      // Le detail, tel que les amis le voient dans le feed, vient des
      // activites (getProfileSessions).
      supabase.rpc("get_profile_practice_days", { p_user_id: userId }),
      // Le forum est public : ses sujets font partie de la vitrine.
      supabase
        .from("forum_topics")
        .select("id, slug, category, title, reply_count, solved_reply_id, created_at")
        .eq("author_id", userId)
        .eq("is_hidden", false)
        .order("created_at", { ascending: false })
        .limit(5),
      // Ses envies de matos : la RLS ne rend que celles que j'ai le droit de
      // voir (« Amis » entre amis, « Public » si son profil est public).
      supabase
        .from("gear_wishlist")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
    ]);

    type FavoriteSongRow = { id: string; song_id: string; slot: number; title: string; artist: string; cover_url: string | null };
    favoriteSongs = ((favSongsData.data || []) as FavoriteSongRow[]).map((row) => ({
      id: row.id,
      position: row.slot,
      song: { id: row.song_id, title: row.title, artist: row.artist, cover_url: row.cover_url ?? undefined },
    }));
    favoriteAlbums = (favAlbumsData.data as FavoriteAlbum[]) || [];

    // Mapper les favorite gear
    const mappedFavGear = ((favGearData.data || []) as Joined<FavoriteGear, "gear">[]).map((fg) => ({
      ...fg,
      gear: one(fg.gear),
    }));
    favoriteGearItems = mappedFavGear as FavoriteGear[];
    gearItems = (gearItemsData.data as PublicGearItem[]) || [];

    allSongs = (allSongsData.data as Song[]) || [];
    recentSongs = (recentSongsData.data as Song[]) || [];
    if (canViewLibrary) {
      totalSongs = songsCountData.count || 0;
      masteredSongs = masteredCountData.count || 0;
    }
    wishlist = (wishlistData.data as WishlistSong[]) || [];
    albumReviews = (albumReviewsData.data as AlbumReview[]) || [];
    totalAlbumReviews = albumReviews.length;
    forumTopics = (forumTopicsData.data as ProfileForumTopic[]) || [];
    gearWishlist = (gearWishlistData.data as GearWishlistItem[]) || [];

    // Map playlists with song count
    playlists = ((playlistsData.data || []) as PlaylistRow[]).map(({ playlist_songs, ...pl }) => {
      const songs = [...(playlist_songs || [])]
        .sort((a, b) => a.position - b.position)
        .map((ps) => one(ps.song))
        .filter((song): song is Song => Boolean(song));
      return { ...pl, songs, song_count: songs.length };
    });

    // Compute practice stats (streak + totals)
    const sessions = (sessionsData.data || []) as { practiced_at: string; duration_minutes: number; session_key: string }[];
    // Une session a plusieurs morceaux a une ligne par morceau : on compte les sessions.
    const totalSessions = new Set(sessions.map((s) => s.session_key)).size;
    const totalMinutes = sessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0);

    // Depuis lundi, a l'heure de Paris, comme le reste de l'app.
    const weekStart = mondayOf(parisDay());
    const minutesThisWeek = sessions
      .filter((s) => parisDay(s.practiced_at) >= weekStart)
      .reduce((sum, s) => sum + (s.duration_minutes || 0), 0);

    const { current: currentStreak } = computeStreak(sessions.map((s) => parisDay(s.practiced_at)));

    practiceStats = { currentStreak, totalSessions, totalMinutes, minutesThisWeek };
  }

  // Récupérer les covers en respectant leur visibilité
  let coversFilter = ["public"];
  if (isOwner) {
    coversFilter = ["public", "friends", "private"];
  } else if (isFriend) {
    coversFilter = ["public", "friends"];
  }

  const { data: covers, count: coversCount } = await supabase
    .from("covers")
    .select(`
      id, user_id, song_id, media_url, media_type, thumbnail_url,
      duration_seconds, file_size_bytes, visibility, description, created_at,
      song:songs(*)
    `, { count: "exact" })
    .eq("user_id", userId)
    .in("visibility", coversFilter)
    .order("created_at", { ascending: false });

  // Mapper les covers
  const mappedCovers = await signCoverMedia(
    ((covers || []) as Joined<CoverWithSong, "song">[]).map((cover) => ({
      ...cover,
      song: one(cover.song),
    })) as CoverWithSong[]
  );

  return {
    profile: profile as Profile,
    favorite_songs: favoriteSongs,
    favorite_albums: favoriteAlbums,
    favorite_gear: favoriteGearItems,
    gear_items: gearItems,
    gear_wishlist: gearWishlist,
    recent_songs: recentSongs,
    recent_covers: mappedCovers,
    all_songs: allSongs,
    wishlist,
    playlists,
    album_reviews: albumReviews,
    practice_stats: practiceStats,
    stats: {
      totalSongs,
      masteredSongs,
      totalCovers: coversCount || 0,
      totalAlbumReviews,
    },
    friendship_status: friendshipStatus,
    friendship_id: friendshipId,
    request_incoming: requestIncoming,
    is_friend: isFriend,
    forum_topics: forumTopics,
  };
}

/**
 * Le profil public d'apres le pseudo, pour la page /commu/amis/[username].
 * Une adresse lisible et partageable, plutot qu'un identifiant.
 */
export async function getPublicProfileByUsername(username: string): Promise<PublicProfile | null> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();

  if (!data) return null;
  return getPublicProfile(data.id);
}

/**
 * Met à jour le profil de l'utilisateur connecté
 * @param input - Champs à mettre à jour
 */
export async function updateProfile(input: UpdateProfileInput): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  // Validation basique côté serveur
  if (input.bio && input.bio.length > 160) {
    return { success: false, error: await tErr("bioLength") };
  }

  // Les rappels et le partage des sessions vivent dans profile_private ;
  // le reste dans profiles
  const {
    practice_reminders,
    share_sessions,
    notify_friends_playing,
    notify_planned,
    notify_planned_missed,
    notify_rehearsals,
    ...publicFields
  } = input;
  const privateFields = {
    ...(practice_reminders !== undefined ? { practice_reminders } : {}),
    ...(share_sessions !== undefined ? { share_sessions } : {}),
    ...(notify_friends_playing !== undefined ? { notify_friends_playing } : {}),
    ...(notify_planned !== undefined ? { notify_planned } : {}),
    ...(notify_planned_missed !== undefined ? { notify_planned_missed } : {}),
    ...(notify_rehearsals !== undefined ? { notify_rehearsals } : {}),
  };
  const [{ error }, { error: privateError }] = await Promise.all([
    Object.keys(publicFields).length > 0
      ? supabase.from("profiles").update(publicFields).eq("id", user.id)
      : Promise.resolve({ error: null }),
    Object.keys(privateFields).length > 0
      ? supabase.from("profile_private").update(privateFields).eq("user_id", user.id)
      : Promise.resolve({ error: null }),
  ]);

  if (error || privateError) {
    console.error("Error updating profile:", error ?? privateError);
    return { success: false, error: await tErr("updateFailed") };
  }

  revalidatePath("/profile");
  revalidatePath("/profil");
  revalidatePath("/profile/edit");
  revalidatePath("/", "layout"); // Revalider le layout pour mettre à jour la sidebar
  return { success: true };
}

/**
 * Ajoute ou met à jour un morceau favori
 * @param input - Morceau et position (1-4)
 */
export async function setFavoriteSong(input: SetFavoriteSongInput): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  // Vérifier que le morceau appartient à l'utilisateur
  const { data: song } = await supabase
    .from("songs")
    .select("id")
    .eq("id", input.song_id)
    .eq("user_id", user.id)
    .single();

  if (!song) {
    return { success: false, error: await tErr("songNotFound") };
  }

  // Un morceau ne peut etre favori qu'une fois (UNIQUE user_id, song_id) :
  // s'il l'est deja a une autre place, il la quitte pour la nouvelle. Sans
  // ca, le choisir a nouveau ou echanger deux favoris echouait.
  const { error: moveError } = await supabase
    .from("favorite_songs")
    .delete()
    .eq("user_id", user.id)
    .eq("song_id", input.song_id)
    .neq("position", input.position);

  if (moveError) {
    console.error("Error moving favorite song:", moveError);
    return { success: false, error: await tErr("favoriteFailed") };
  }

  // Upsert : remplace si position existante, sinon insère
  const { error } = await supabase
    .from("favorite_songs")
    .upsert({
      user_id: user.id,
      song_id: input.song_id,
      position: input.position,
    }, {
      onConflict: "user_id,position"
    });

  if (error) {
    console.error("Error setting favorite song:", error);
    return { success: false, error: await tErr("favoriteFailed") };
  }

  revalidatePath("/profile");
  revalidatePath("/profil");
  revalidatePath("/profile/edit");
  return { success: true };
}

/**
 * Supprime un morceau favori par position
 * @param position - Position du morceau à supprimer (1-4)
 */
export async function removeFavoriteSong(position: number): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  const { error } = await supabase
    .from("favorite_songs")
    .delete()
    .eq("user_id", user.id)
    .eq("position", position);

  if (error) {
    console.error("Error removing favorite song:", error);
    return { success: false, error: await tErr("deleteFailed") };
  }

  revalidatePath("/profile");
  revalidatePath("/profil");
  revalidatePath("/profile/edit");
  return { success: true };
}

/**
 * Ajoute ou met à jour un album favori
 * @param input - Album et position (1-4)
 */
export async function setFavoriteAlbum(input: SetFavoriteAlbumInput): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  // Upsert : remplace si position existante, sinon insère
  const { error } = await supabase
    .from("favorite_albums")
    .upsert({
      user_id: user.id,
      ...input,
    }, {
      onConflict: "user_id,position"
    });

  if (error) {
    console.error("Error setting favorite album:", error);
    return { success: false, error: await tErr("favoriteFailed") };
  }

  revalidatePath("/profile");
  revalidatePath("/profil");
  revalidatePath("/profile/edit");
  return { success: true };
}

/**
 * Supprime un album favori par position
 * @param position - Position de l'album à supprimer (1-4)
 */
export async function removeFavoriteAlbum(position: number): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  const { error } = await supabase
    .from("favorite_albums")
    .delete()
    .eq("user_id", user.id)
    .eq("position", position);

  if (error) {
    console.error("Error removing favorite album:", error);
    return { success: false, error: await tErr("deleteFailed") };
  }

  revalidatePath("/profile");
  revalidatePath("/profil");
  revalidatePath("/profile/edit");
  return { success: true };
}
