"use client";

import { useTranslations } from "next-intl";
import type { ProfileTierList } from "@/lib/actions/tier-lists";
import { TierListSummary } from "./tier-list-summary";

/**
 * Les classements d'albums d'une personne, sur son profil.
 *
 * Le sien : avec une invitation quand il n'y en a pas encore. Celui d'un
 * ami : rien quand il n'y en a pas. Chaque classement ouvre la page de
 * l'artiste sur le bon onglet (`?classement=`).
 */
export function ProfileTierLists({
  lists,
  username,
  own = false,
}: {
  lists: ProfileTierList[];
  /** Le pseudo de l'ami, pour ouvrir son onglet sur la page de l'artiste. */
  username?: string;
  own?: boolean;
}) {
  const t = useTranslations("profile.tierLists");
  if (lists.length === 0 && !own) return null;

  return (
    <section aria-labelledby="profile-tier-lists">
      <h2
        id="profile-tier-lists"
        className="mb-3 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
      >
        {own ? t("mine") : t("theirs")}
      </h2>
      {lists.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lists.map((list) => (
            <li key={list.artist_deezer_id}>
              <TierListSummary
                artistName={list.artist_name}
                artistPictureUrl={list.artist_picture_url}
                albums={list.albums}
                label={t("albums", { count: list.albums.length })}
                href={`/artists/${encodeURIComponent(list.artist_deezer_id)}?classement=${
                  own || !username ? "moi" : encodeURIComponent(username)
                }`}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
