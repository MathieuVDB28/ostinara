"use server";

import { revalidatePath } from "next/cache";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { tErr } from "@/i18n/server";
import { PATHS_BY_ID, pathNeighbour } from "@/lib/paths/catalog";
import { countUsage } from "@/lib/usage-server";
import { requirePaidPlan } from "@/lib/actions/plan";

/**
 * Commencer un parcours, ou le recommencer (remet le debut a maintenant).
 * Free : un seul parcours a la fois (RLS) ; `locked` s'il en suit deja un.
 */
export async function startPath(pathId: string): Promise<{ success: boolean; locked?: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  if (!PATHS_BY_ID[pathId]) return { success: false, error: await tErr("createFailed") };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("path_enrollments")
    .select("id")
    .eq("user_id", user.id)
    .eq("path_id", pathId)
    .maybeSingle();

  const { error } = existing
    ? await supabase.from("path_enrollments").update({ started_at: new Date().toISOString() }).eq("id", existing.id)
    : await supabase.from("path_enrollments").insert({ user_id: user.id, path_id: pathId });

  if (error) {
    if (error.code === "42501") {
      countUsage("limit", "paths");
      return { success: false, locked: true };
    }
    console.error("Error starting path:", error);
    return { success: false, error: await tErr("createFailed") };
  }
  revalidatePath("/jouer/parcours");
  revalidatePath("/accueil");
  return { success: true };
}

/**
 * Passer d'un parcours termine au niveau suivant. Pro et Band gardent le
 * parcours termine ; en Free, il laisse sa place. S'il en reste un autre en
 * cours (ancien abonne), on ne quitte rien : le suivant serait refuse.
 */
export async function moveToNextPath(pathId: string): Promise<{ success: boolean; locked?: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const path = PATHS_BY_ID[pathId];
  const next = path && pathNeighbour(path, 1);
  if (!next) return { success: false, error: await tErr("createFailed") };

  const { allowed } = await requirePaidPlan();
  if (!allowed) {
    const supabase = await createClient();
    const { data: enrolled, error } = await supabase.from("path_enrollments").select("path_id").eq("user_id", user.id);
    if (error) return { success: false, error: await tErr("createFailed") };
    if (enrolled.some((e) => e.path_id !== pathId)) {
      countUsage("limit", "paths");
      return { success: false, locked: true };
    }
    const left = await leavePath(pathId);
    if (!left.success) return left;
  }
  return startPath(next.id);
}

/** Quitter un parcours (un compte Free peut alors en commencer un autre). */
export async function leavePath(pathId: string): Promise<{ success: boolean; error?: string }> {
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };
  const supabase = await createClient();
  const { error } = await supabase.from("path_enrollments").delete().eq("user_id", user.id).eq("path_id", pathId);
  if (error) return { success: false, error: await tErr("deleteFailed") };
  revalidatePath("/jouer/parcours");
  revalidatePath("/accueil");
  return { success: true };
}
