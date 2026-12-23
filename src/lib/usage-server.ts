import { after } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { UsageEvent, UsageFeature } from "@/lib/usage-features";

/** Le meme compteur, cote serveur, apres la reponse. */
export function countUsage(event: UsageEvent, feature: UsageFeature): void {
  after(async () => {
    const { error } = await createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    ).rpc("track_usage", { p_event: event, p_feature: feature });
    if (error) console.error("Error tracking usage:", error);
  });
}

/** Un refus du plan Free : le message, et la fonction pour le lien vers les tarifs. */
export function limitReached(error: string, feature: UsageFeature) {
  countUsage("limit", feature);
  return { success: false as const, error, limit: feature };
}
