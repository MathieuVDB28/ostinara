"use server";

import { signCoverMedia } from "@/lib/storage/cover-media";
import { PUBLIC_PROFILE_COLUMNS } from "@/lib/public-profile";
import { tErr } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { PROFILE_INSTRUMENTS_SELECT } from "@/lib/instruments";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { createActivity } from "./activities";
import { sendPushNotification } from "@/lib/notifications";
import type {
  Friend,
  FriendRequest,
  FriendProfile,
  UserSearchResult,
  Profile,
  Song,
  CoverWithSong,
  Friendship,
} from "@/types";
import { syncBadges } from "@/lib/badges/sync";
import { blockedEitherWay } from "@/lib/blocks";
import { limitReached } from "@/lib/usage-server";
import type { UsageFeature } from "@/lib/usage-features";
import type { BlockedUser } from "@/components/profile/blocked-users";

const FREE_PLAN_FRIENDS_LIMIT = 5;

// === HELPER: Vérifier la limite d'amis pour le plan free ===
async function canAddFriend(): Promise<{ allowed: boolean; reason?: string; limited?: boolean }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { allowed: false, reason: await tErr("notAuthenticated") };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .single();

  if (profile?.plan !== "free") {
    return { allowed: true };
  }

  // Compter les amis acceptés
  const { count } = await supabase
    .from("friendships")
    .select("*", { count: "exact", head: true })
    .eq("status", "accepted")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

  if (count !== null && count >= FREE_PLAN_FRIENDS_LIMIT) {
    return {
      allowed: false,
      limited: true,
      reason: await tErr("friendLimit", { limit: FREE_PLAN_FRIENDS_LIMIT }),
    };
  }

  return { allowed: true };
}

// === Rechercher des utilisateurs par username ===
export async function searchUsers(query: string): Promise<UserSearchResult[]> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user || !query.trim()) {
    return [];
  }

  // Rechercher les profils correspondants
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url")
    .ilike("username", `%${query}%`)
    .limit(10);

  if (error || !profiles) {
    console.error("Error searching users:", error);
    return [];
  }

  // Qui m'a bloque n'apparait pas ; qui je bloque se retrouve dans les reglages.
  const hidden = await blockedEitherWay(user.id);
  const visible = profiles.filter((p) => !hidden.has(p.id));
  if (visible.length === 0) return [];

  // Récupérer les relations existantes avec ces profils
  const profileIds = visible.map((p) => p.id);

  const { data: friendships } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id, status")
    .or(
      `and(requester_id.eq.${user.id},addressee_id.in.(${profileIds.join(",")})),and(addressee_id.eq.${user.id},requester_id.in.(${profileIds.join(",")}))`
    );

  // Mapper les résultats avec le statut d'amitié
  return visible.map((profile) => {
    if (profile.id === user.id) {
      return { ...profile, friendshipStatus: "self" as const };
    }

    const friendship = friendships?.find(
      (f) =>
        (f.requester_id === user.id && f.addressee_id === profile.id) ||
        (f.addressee_id === user.id && f.requester_id === profile.id)
    );

    return {
      ...profile,
      friendshipStatus: friendship?.status || ("none" as const),
    };
  });
}

// === Envoyer une demande d'ami ===
export async function sendFriendRequest(
  addresseeId: string
): Promise<{ success: boolean; error?: string; limit?: UsageFeature }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  if (user.id === addresseeId) {
    return { success: false, error: await tErr("cannotAddSelf") };
  }

  // Vérifier la limite d'amis
  const limitCheck = await canAddFriend();
  if (!limitCheck.allowed) {
    return limitCheck.limited
      ? limitReached(limitCheck.reason ?? "", "friends")
      : { success: false, error: limitCheck.reason };
  }

  // Vérifier si une relation existe déjà
  const { data: existing } = await supabase
    .from("friendships")
    .select("id, status")
    .or(
      `and(requester_id.eq.${user.id},addressee_id.eq.${addresseeId}),and(requester_id.eq.${addresseeId},addressee_id.eq.${user.id})`
    )
    .single();

  if (existing) {
    if (existing.status === "accepted") {
      return { success: false, error: await tErr("alreadyFriends") };
    }
    if (existing.status === "pending") {
      return { success: false, error: await tErr("requestPending") };
    }
    if (existing.status === "blocked") {
      return { success: false, error: await tErr("cannotSendRequest") };
    }
  }

  // Récupérer le profil de l'utilisateur qui envoie la demande
  const { data: requesterProfile } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", user.id)
    .single();

  // Créer la demande
  const { error } = await supabase.from("friendships").insert({
    requester_id: user.id,
    addressee_id: addresseeId,
    status: "pending",
  });

  if (error) {
    // Bloque dans un sens ou dans l'autre : on ne dit pas lequel.
    console.error("Error sending friend request:", error);
    return { success: false, error: await tErr("requestSendFailed") };
  }

  // Envoyer une notification push au destinataire
  const senderName = requesterProfile?.display_name || requesterProfile?.username || null;
  await sendPushNotification(
    addresseeId,
    (t) => ({
      title: t("friendRequest.title"),
      body: t("friendRequest.body", { name: senderName ?? t("someone") }),
      data: { url: "/friends" },
    }),
    "friend_request"
  );

  revalidatePath("/friends");
  return { success: true };
}

// === Accepter une demande d'ami ===
export async function acceptFriendRequest(
  friendshipId: string
): Promise<{ success: boolean; error?: string; limit?: UsageFeature }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  // Vérifier la limite d'amis
  const limitCheck = await canAddFriend();
  if (!limitCheck.allowed) {
    return limitCheck.limited
      ? limitReached(limitCheck.reason ?? "", "friends")
      : { success: false, error: limitCheck.reason };
  }

  // Vérifier que la demande existe et est adressée à l'utilisateur
  const { data: friendship } = await supabase
    .from("friendships")
    .select(
      "*, requester:profiles!friendships_requester_id_fkey(id, username, display_name)"
    )
    .eq("id", friendshipId)
    .eq("addressee_id", user.id)
    .eq("status", "pending")
    .single();

  if (!friendship) {
    return { success: false, error: await tErr("requestNotFound") };
  }

  // Mettre à jour le statut
  const { error } = await supabase
    .from("friendships")
    .update({ status: "accepted" })
    .eq("id", friendshipId);

  if (error) {
    console.error("Error accepting friend request:", error);
    return { success: false, error: await tErr("acceptFailed") };
  }

  // Créer une activité pour l'utilisateur qui accepte
  await createActivity({
    type: "friend_added",
    reference_id: friendship.requester_id,
    metadata: {
      friend_username: (friendship.requester as Profile).username,
    },
  });

  // Récupérer le profil de l'utilisateur qui accepte
  const { data: accepterProfile } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", user.id)
    .single();

  // Notifier le demandeur que sa demande a été acceptée
  const accepterName = accepterProfile?.display_name || accepterProfile?.username || null;
  await sendPushNotification(
    friendship.requester_id,
    (t) => ({
      title: t("friendAccepted.title"),
      body: t("friendAccepted.body", { name: accepterName ?? t("someone") }),
      data: { url: "/friends" },
    }),
    "friend_accepted"
  );

  revalidatePath("/friends");
  revalidatePath("/feed");
  // Un morceau, une session, un album… peuvent debloquer un badge.
  await syncBadges();
  return { success: true };
}

// === Rejeter une demande d'ami ===
export async function rejectFriendRequest(
  friendshipId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  const { error } = await supabase
    .from("friendships")
    .delete()
    .eq("id", friendshipId)
    .eq("addressee_id", user.id)
    .eq("status", "pending");

  if (error) {
    console.error("Error rejecting friend request:", error);
    return { success: false, error: await tErr("rejectFailed") };
  }

  revalidatePath("/friends");
  return { success: true };
}

// === Supprimer un ami ===
export async function removeFriend(
  friendshipId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return { success: false, error: await tErr("notAuthenticated") };
  }

  const { error } = await supabase
    .from("friendships")
    .delete()
    .eq("id", friendshipId)
    .eq("status", "accepted")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

  if (error) {
    console.error("Error removing friend:", error);
    return { success: false, error: await tErr("deleteFailed") };
  }

  revalidatePath("/friends");
  return { success: true };
}

// === Bloquer quelqu'un ===
// La base retire l'amitie et les invitations de groupe en attente (trigger de
// la migration 20261215_plans_lot_2). La personne n'est pas prevenue.
export async function blockUser(userId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const { error } = await supabase
    .from("user_blocks")
    .upsert({ blocker_id: user.id, blocked_id: userId }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
  if (error) {
    console.error("Error blocking user:", error);
    return { success: false, error: await tErr("blockFailed") };
  }

  revalidatePath("/commu", "layout");
  return { success: true };
}

export async function unblockUser(userId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const { error } = await supabase
    .from("user_blocks")
    .delete()
    .eq("blocker_id", user.id)
    .eq("blocked_id", userId);
  if (error) {
    console.error("Error unblocking user:", error);
    return { success: false, error: await tErr("updateFailed") };
  }
  return { success: true };
}

/** Les personnes que j'ai bloquees, la derniere d'abord. */
export async function getBlockedUsers(): Promise<BlockedUser[]> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from("user_blocks")
    .select("blocked:profiles!user_blocks_blocked_id_fkey(id, username, display_name, avatar_url)")
    .eq("blocker_id", user.id)
    .order("created_at", { ascending: false });
  if (error) console.error("Error fetching blocked users:", error);
  return (data ?? []).map((row) => row.blocked as unknown as BlockedUser);
}

// === Récupérer la liste des amis ===
export async function getFriends(): Promise<Friend[]> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return [];
  }

  const { data, error } = await supabase
    .from("friendships")
    .select(
      `
      id,
      created_at,
      requester:profiles!friendships_requester_id_fkey(id, username, display_name, avatar_url, plan, ${PROFILE_INSTRUMENTS_SELECT}),
      addressee:profiles!friendships_addressee_id_fkey(id, username, display_name, avatar_url, plan, ${PROFILE_INSTRUMENTS_SELECT})
    `
    )
    .eq("status", "accepted")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching friends:", error);
    return [];
  }

  // Mapper pour retourner le profil de l'ami (pas le nôtre)
  return data.map((f) => {
    const requester = f.requester as unknown as Profile;
    const addressee = f.addressee as unknown as Profile;
    return {
      id: f.id,
      profile: requester.id === user.id ? addressee : requester,
      since: f.created_at,
    };
  });
}

// === Récupérer les demandes en attente ===
export async function getPendingRequests(): Promise<FriendRequest[]> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return [];
  }

  const { data, error } = await supabase
    .from("friendships")
    .select(
      `
      id,
      created_at,
      requester:profiles!friendships_requester_id_fkey(id, username, display_name, avatar_url)
    `
    )
    .eq("addressee_id", user.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching pending requests:", error);
    return [];
  }

  return data.map((r) => ({
    id: r.id,
    requester: r.requester as unknown as Profile,
    created_at: r.created_at,
  }));
}

// === Compter les demandes en attente (pour le badge) ===
export async function getPendingRequestsCount(): Promise<number> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return 0;
  }

  const { count, error } = await supabase
    .from("friendships")
    .select("*", { count: "exact", head: true })
    .eq("addressee_id", user.id)
    .eq("status", "pending");

  if (error) {
    console.error("Error counting pending requests:", error);
    return 0;
  }

  return count || 0;
}

// === Compter le nombre total d'amis acceptés ===
export async function getFriendsCount(): Promise<number> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return 0;
  }

  const { count, error } = await supabase
    .from("friendships")
    .select("*", { count: "exact", head: true })
    .eq("status", "accepted")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

  if (error) {
    console.error("Error counting friends:", error);
    return 0;
  }

  return count || 0;
}

// === Récupérer le profil complet d'un ami ===
export async function getFriendProfile(
  friendId: string
): Promise<FriendProfile | null> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return null;
  }

  // Vérifier qu'ils sont amis
  const { data: friendship } = await supabase
    .from("friendships")
    .select("*")
    .eq("status", "accepted")
    .or(
      `and(requester_id.eq.${user.id},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${user.id})`
    )
    .single();

  if (!friendship) {
    return null;
  }

  // Récupérer le profil (colonnes publiques : pas l'abonnement d'un ami)
  const { data: profile } = await supabase
    .from("profiles")
    .select(PUBLIC_PROFILE_COLUMNS)
    .eq("id", friendId)
    .single();

  if (!profile) {
    return null;
  }

  // Récupérer les morceaux de l'ami
  const { data: songs } = await supabase
    .from("songs")
    .select("*")
    .eq("user_id", friendId)
    .order("created_at", { ascending: false });

  // Récupérer les covers visibles (friends ou public)
  const { data: covers } = await supabase
    .from("covers")
    .select(`*, song:songs(*)`)
    .eq("user_id", friendId)
    .in("visibility", ["friends", "public"])
    .order("created_at", { ascending: false });

  const songsList = (songs || []) as Song[];

  return {
    profile: profile as Profile,
    songs: songsList,
    covers: await signCoverMedia((covers || []) as CoverWithSong[]),
    friendship: friendship as Friendship,
    stats: {
      totalSongs: songsList.length,
      masteredSongs: songsList.filter((s) => s.status === "mastered").length,
      totalCovers: (covers || []).length,
    },
  };
}

// === Vérifier les infos de limite d'amis ===
export async function getFriendsLimitInfo(): Promise<{
  isLimited: boolean;
  current: number;
  limit: number;
} | null> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();

  if (!user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .single();

  if (profile?.plan !== "free") {
    return null;
  }

  const { count } = await supabase
    .from("friendships")
    .select("*", { count: "exact", head: true })
    .eq("status", "accepted")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

  return {
    isLimited: true,
    current: count || 0,
    limit: FREE_PLAN_FRIENDS_LIMIT,
  };
}
