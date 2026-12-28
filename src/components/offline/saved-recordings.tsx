"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icon";
import { isExpired, listRecordings, readRecordingFile } from "@/lib/offline/recordings";
import type { SavedRecording } from "@/types";
import { HEADING, PILL } from "./offline-kit";

/** Ecouter un enregistrement garde ici : le fichier n'est lu qu'au premier appui. */
export function RecordingPlayer({ recording }: { recording: SavedRecording }) {
  const t = useTranslations("offline.device");
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  if (missing) return <p className="mt-2 text-sm text-destructive">{t("missing")}</p>;
  if (!url) {
    return (
      <button
        type="button"
        className={`${PILL} mt-2`}
        onClick={async () => {
          const file = await readRecordingFile(recording.userId, recording.id);
          if (file) setUrl(URL.createObjectURL(file));
          else setMissing(true);
        }}
      >
        <Icon name="play_arrow" className="h-4 w-4" />
        {t("listen")}
      </button>
    );
  }
  return recording.mediaType === "video" ? (
    <video src={url} controls autoPlay playsInline aria-label={recording.title} className="mt-2 w-full rounded-xl" onError={() => setMissing(true)} />
  ) : (
    <audio src={url} controls autoPlay aria-label={recording.title} className="mt-2 w-full" onError={() => setMissing(true)} />
  );
}

/** Sur la fiche d'un morceau du groupe, sans reseau : ce qu'on a prepare. */
export function SongRecordings({ userId, bandSongId }: { userId: string; bandSongId: string }) {
  const t = useTranslations("offline.device");
  const [list, setList] = useState<SavedRecording[]>([]);
  useEffect(() => {
    let cancelled = false;
    void listRecordings(userId).then((all) => {
      if (!cancelled) setList(all.filter((one) => one.bandSongId === bandSongId && !isExpired(one)));
    });
    return () => {
      cancelled = true;
    };
  }, [userId, bandSongId]);
  if (list.length === 0) return null;
  return (
    <section>
      <h2 className={`${HEADING} mb-1`}>{t("recordings")}</h2>
      <ul>
        {list.map((one) => (
          <li key={one.id} className="border-b border-border py-3">
            <p className="font-semibold">{one.title}</p>
            <RecordingPlayer recording={one} />
          </li>
        ))}
      </ul>
    </section>
  );
}
