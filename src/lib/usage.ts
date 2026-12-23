"use client";

import { createClient } from "@/lib/supabase/client";
import type { UsageEvent, UsageFeature } from "@/lib/usage-features";

// Une vue compte une fois par ouverture de l'app : en memoire, rien n'est
// ecrit sur l'appareil.
const seen = new Set<string>();

/** Ajoute 1 au total du jour. Ne bloque rien, n'echoue jamais bruyamment. */
export function trackUsage(event: Exclude<UsageEvent, "limit" | "checkout" | "subscribed">, feature: UsageFeature): void {
  if (event !== "upsell_click") {
    const key = `${event}:${feature}`;
    if (seen.has(key)) return;
    seen.add(key);
  }
  void createClient()
    .rpc("track_usage", { p_event: event, p_feature: feature })
    .then(undefined, () => undefined);
}
