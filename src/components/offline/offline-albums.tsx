"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Cover } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icon";
import { StarRating } from "@/components/ui/star-rating";
import type { OfflineAlbum } from "@/types";
import { BackLink, Empty, HEADING, LABEL } from "./offline-kit";
import { EditError, SAVE, useOfflineEdit } from "./offline-edit";

/** La limite de la table album_reviews. */
const REVIEW_MAX = 2000;

export function OfflineAlbums({ albums }: { albums: OfflineAlbum[] }) {
  const t = useTranslations("offline.edit");
  const groups = [
    { title: t("toListen"), list: albums.filter((album) => album.rating === null) },
    { title: t("rated"), list: albums.filter((album) => album.rating !== null) },
  ].filter((group) => group.list.length > 0);
  if (groups.length === 0) return <Empty>{t("noAlbums")}</Empty>;
  return groups.map((group) => (
    <section key={group.title} className="mt-6">
      <h2 className={`${HEADING} mb-2`}>{group.title}</h2>
      <ul>
        {group.list.map((album) => (
          <li key={album.id} className="border-b border-border">
            <a href={`#album/${album.id}`} className="flex items-center gap-3 py-2.5 hover:bg-accent/50">
              <Cover src={album.cover_url} className="h-12 w-12 rounded-md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{album.album_name}</span>
                <span className="block truncate text-sm text-muted-foreground">{album.artist_name}</span>
              </span>
              {album.rating !== null && (
                <span className="tabular flex shrink-0 items-center gap-1 text-sm font-semibold">
                  <Icon name="star" className="h-4 w-4 text-primary" />
                  {album.rating / 2}
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </section>
  ));
}

export function OfflineAlbumView({ album }: { album: OfflineAlbum }) {
  const t = useTranslations("offline.edit");
  const edit = useOfflineEdit();
  const [stars, setStars] = useState((album.rating ?? 0) / 2);
  const [text, setText] = useState(album.review ?? "");
  const [state, setState] = useState<"idle" | "kept" | "failed">("idle");
  const changed = stars * 2 !== (album.rating ?? 0) || text.trim() !== (album.review ?? "").trim();

  const save = async () => {
    const kept = await edit!(
      { kind: "album", album, rating: Math.round(stars * 2), text: text.trim(), base: album.review ?? "" },
      album.album_name
    );
    setState(kept ? "kept" : "failed");
  };
  return (
    <>
      <BackLink href="#biblio/albums" />
      <div className="flex items-center gap-4">
        <Cover src={album.cover_url} className="h-24 w-24 rounded-lg" priority />
        <div className="min-w-0">
          <h1 className="break-words font-display text-4xl font-extrabold uppercase leading-[0.95]">{album.album_name}</h1>
          <p className="mt-1 text-muted-foreground">{album.artist_name}</p>
        </div>
      </div>
      <p className={`${LABEL} mb-2 mt-7`}>{t("rating")}</p>
      <StarRating value={stars} size="lg" onChange={edit ? (value) => { setStars(value); setState("idle"); } : undefined} />
      <label htmlFor="offline-review" className={`${LABEL} mb-2 mt-6 block`}>{t("review")}</label>
      <textarea id="offline-review" value={text} readOnly={!edit} maxLength={REVIEW_MAX} rows={6}
        onChange={(event) => { setText(event.target.value); setState("idle"); }}
        className="w-full rounded-xl border border-input bg-card p-3 text-base" />
      {edit && changed && stars > 0 && <button type="button" onClick={save} className={`${SAVE} mt-3`}>{t("save")}</button>}
      {state === "kept" && !changed && <p role="status" className="mt-3 text-sm text-muted-foreground">{t("kept")}</p>}
      <EditError show={state === "failed"} />
    </>
  );
}
