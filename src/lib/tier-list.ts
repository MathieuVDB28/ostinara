/**
 * Tier list des albums d'un artiste : regles partagees client / serveur.
 *
 * Les notes sont stockees sur 10 (une unite par demi-etoile). Un tier
 * couvre deux unites : 9-10 = S, 7-8 = A, 5-6 = B, 3-4 = C, 0-2 = D. Les
 * seuils en x,5 servent aussi aux moyennes de la commu, qui tombent
 * entre deux notes.
 */

export const TIERS = ["S", "A", "B", "C", "D"] as const;
export type Tier = (typeof TIERS)[number];

export interface TierPlacement {
  /** Identifiant Deezer de l'album. */
  id: string;
  tier: Tier;
}

export type TierGroups = Record<Tier, string[]>;

/** Poids de l'avis « moyen » dans la moyenne de la commu, en nombre de notes. */
export const COMMUNITY_PRIOR_WEIGHT = 3;

/** Un classement ne garde pas plus d'albums (garde-fou, cf. la migration). */
export const MAX_TIER_PLACEMENTS = 300;

const TIER_FLOORS: [Tier, number][] = [
  ["S", 8.5],
  ["A", 6.5],
  ["B", 4.5],
  ["C", 2.5],
];

export function tierForScore(score: number): Tier {
  for (const [tier, floor] of TIER_FLOORS) if (score >= floor) return tier;
  return "D";
}

export function isTier(value: unknown): value is Tier {
  return (TIERS as readonly unknown[]).includes(value);
}

/**
 * De combien de tiers `a` place l'album plus haut que `b` : 2 = deux tiers
 * au-dessus, -1 = un tier en dessous, 0 = d'accord.
 */
export function tierDelta(a: Tier, b: Tier): number {
  return TIERS.indexOf(b) - TIERS.indexOf(a);
}

export interface CommunityScore {
  /** Moyenne ponderee, sur 10 : elle range et donne le tier. */
  score: number;
  /** Moyenne brute, sur 10 : celle qu'on affiche. */
  avg: number;
  count: number;
}

/**
 * Moyenne bayesienne : chaque album part de la moyenne de l'artiste,
 * comptee pour COMMUNITY_PRIOR_WEIGHT notes. Un 10 donne par une seule
 * personne ne passe pas devant un 9 donne par trente.
 */
export function communityScores(
  stats: Record<string, { avg_rating: number; review_count: number }>
): Record<string, CommunityScore> {
  const entries = Object.entries(stats).filter(([, s]) => s.review_count > 0);
  const total = entries.reduce((sum, [, s]) => sum + s.review_count, 0);
  if (total === 0) return {};
  const mean = entries.reduce((sum, [, s]) => sum + s.avg_rating * s.review_count, 0) / total;
  const m = COMMUNITY_PRIOR_WEIGHT;

  return Object.fromEntries(
    entries.map(([id, s]) => [
      id,
      {
        score: (s.review_count * s.avg_rating + m * mean) / (s.review_count + m),
        avg: s.avg_rating,
        count: s.review_count,
      },
    ])
  );
}

/**
 * Le classement de la commu.
 *
 * Le tier vient de la moyenne brute : avec peu de notes, la moyenne
 * ponderee tire tout vers la moyenne de l'artiste, et un album note 2/5
 * finissait en A. La moyenne ponderee range ensuite les albums d'un meme
 * tier : un 5/5 d'une seule personne ne passe pas devant un 4,8 de trente.
 */
export function communityPlacements(scores: Record<string, CommunityScore>): TierPlacement[] {
  return Object.entries(scores)
    .map(([id, s]) => ({ id, s, tier: tierForScore(s.avg) }))
    .sort(
      (a, b) =>
        TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || b.s.score - a.s.score || b.s.count - a.s.count
    )
    .map(({ id, tier }) => ({ id, tier }));
}

/**
 * Le classement d'une personne.
 *
 * Sans classement enregistre, il suit ses notes (a note egale, l'avis de
 * la commu departage). Avec, il garde l'ordre enregistre ; un album note
 * depuis entre a la fin du tier de sa note, un album qui n'est plus note
 * en sort.
 */
export function personalPlacements(
  ratings: Record<string, number>,
  saved: TierPlacement[] | null,
  tieBreak: Record<string, CommunityScore> = {}
): TierPlacement[] {
  const byRating = (a: string, b: string) =>
    ratings[b] - ratings[a] || (tieBreak[b]?.score ?? 0) - (tieBreak[a]?.score ?? 0);

  if (!saved) {
    return Object.keys(ratings)
      .sort(byRating)
      .map((id) => ({ id, tier: tierForScore(ratings[id]) }));
  }

  const groups = emptyGroups();
  const seen = new Set<string>();
  for (const placement of saved) {
    if (!(placement.id in ratings) || seen.has(placement.id)) continue;
    seen.add(placement.id);
    groups[placement.tier].push(placement.id);
  }
  const added = Object.keys(ratings).filter((id) => !seen.has(id)).sort(byRating);
  for (const id of added) groups[tierForScore(ratings[id])].push(id);

  return flattenGroups(groups);
}

export function emptyGroups(): TierGroups {
  return { S: [], A: [], B: [], C: [], D: [] };
}

export function groupPlacements(placements: TierPlacement[]): TierGroups {
  const groups = emptyGroups();
  for (const placement of placements) groups[placement.tier].push(placement.id);
  return groups;
}

export function flattenGroups(groups: TierGroups): TierPlacement[] {
  return TIERS.flatMap((tier) => groups[tier].map((id) => ({ id, tier })));
}

/** Ce qu'envoie le navigateur, ou ce qu'on lit en base : rien d'autre ne passe. */
export function sanitizePlacements(input: unknown): TierPlacement[] | null {
  if (!Array.isArray(input) || input.length > MAX_TIER_PLACEMENTS) return null;
  const seen = new Set<string>();
  const result: TierPlacement[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return null;
    const { id, tier } = item as Record<string, unknown>;
    if (typeof id !== "string" || id.length === 0 || id.length > 32 || !isTier(tier)) return null;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push({ id, tier });
  }
  return result;
}
