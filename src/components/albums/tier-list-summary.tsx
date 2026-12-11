"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Cover } from "@/components/ui/cover";
import { TIERS, type Tier } from "@/lib/tier-list";

/** Une seule teinte, du plus fort au plus discret : la charte, sans nouvelle couleur. */
export const TIER_STYLE: Record<Tier, string> = {
  S: "bg-primary text-primary-foreground",
  A: "bg-primary/75 text-primary-foreground",
  B: "bg-primary/40 text-foreground",
  C: "bg-secondary text-secondary-foreground",
  D: "bg-muted text-muted-foreground",
};

export interface TierSummaryAlbum {
  id: string;
  tier: Tier;
  name: string;
  cover_url: string | null;
}

/**
 * Un classement en raccourci : l'artiste, puis ses tiers en une bande de
 * pochettes. Sert au feed (le haut du classement) et au profil.
 */
export function TierListSummary({
  artistName,
  artistPictureUrl,
  albums,
  label,
  href,
  max = 8,
}: {
  artistName: string;
  artistPictureUrl: string | null;
  albums: TierSummaryAlbum[];
  label: string;
  href: string;
  /** Au-dela, « +3 ». */
  max?: number;
}) {
  const t = useTranslations("profile.tierLists");
  const shown = albums.slice(0, max);
  const rest = albums.length - shown.length;

  return (
    <Link
      href={href}
      aria-label={t("open", { artist: artistName })}
      className="block rounded-xl border border-border p-3 transition-colors hover:bg-accent/50"
    >
      <div className="mb-2.5 flex items-center gap-2.5">
        <Cover src={artistPictureUrl} alt="" className="h-10 w-10 rounded-full" />
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-extrabold uppercase leading-tight">{artistName}</p>
          <p className="truncate text-xs text-muted-foreground">{label}</p>
        </div>
      </div>
      <ol className="flex flex-wrap items-center gap-1.5">
        {TIERS.flatMap((tier) => {
          const inTier = shown.filter((album) => album.tier === tier);
          if (inTier.length === 0) return [];
          return [
            <li key={tier} className="flex items-center gap-1">
              <span
                className={`flex h-10 w-6 items-center justify-center rounded font-display text-sm font-extrabold ${TIER_STYLE[tier]}`}
              >
                {tier}
              </span>
              {inTier.map((album) => (
                <Cover key={album.id} src={album.cover_url} alt={album.name} className="h-10 w-10 rounded" />
              ))}
            </li>,
          ];
        })}
        {rest > 0 && (
          <li className="flex h-10 items-center px-1 text-xs font-bold text-muted-foreground">{t("more", { count: rest })}</li>
        )}
      </ol>
    </Link>
  );
}
