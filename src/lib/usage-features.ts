/**
 * Ce que l'on compte (table `usage_counters`, page admin) : des totaux par
 * jour, sans personne derriere. Memes listes que la fonction SQL
 * `track_usage` (migration 20261220_song_charts) : un nom absent la-bas est
 * ignore. `audio` (la reconnaissance, retiree en decembre 2026) ne reste que pour
 * lire les anciens compteurs.
 */
export const USAGE_EVENTS = ["limit", "upsell_view", "upsell_click", "pricing", "checkout", "subscribed"] as const;
export type UsageEvent = (typeof USAGE_EVENTS)[number];

export const USAGE_FEATURES = [
  "songs", "learn", "instruments", "covers", "friends", "albums", "gear", "setups", "gear_wishlist",
  "goals", "goal_tempo", "paths", "planned", "recurrence", "agenda", "stats", "tempo_curve", "tempo_ramp",
  "loops", "sheets", "stage", "takes", "tabs", "audio", "album_reco", "live", "live_chat", "month_recap", "export", "band", "offer",
  "account", "direct",
] as const;
export type UsageFeature = (typeof USAGE_FEATURES)[number];

export function toUsageFeature(value: unknown, fallback: UsageFeature = "direct"): UsageFeature {
  return USAGE_FEATURES.includes(value as UsageFeature) ? (value as UsageFeature) : fallback;
}

/** La page Tarifs, en gardant ce qui y a mene. */
export function pricingHref(source: UsageFeature): string {
  return `/pricing?de=${source}`;
}
