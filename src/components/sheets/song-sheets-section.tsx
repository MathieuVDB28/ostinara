"use client";

import dynamic from "next/dynamic";
import { ChevronDown, FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Song } from "@/types";

// Charge au premier depliage, comme le lecteur « Travailler un passage ».
const SongSheets = dynamic(() => import("./song-sheets").then((m) => m.SongSheets), { ssr: false });

interface SongSheetsSectionProps {
  song: Song;
  isPro: boolean;
  initiallyOpen?: boolean;
}

/** « Partitions », replie sous la tab du morceau dans Jouer. */
export function SongSheetsSection({ song, isPro, initiallyOpen = false }: SongSheetsSectionProps) {
  const t = useTranslations("sheets");
  const [open, setOpen] = useState(initiallyOpen);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (initiallyOpen) ref.current?.scrollIntoView({ block: "start" });
  }, [initiallyOpen]);

  return (
    <section ref={ref} className="scroll-mt-20 border-t border-border">
      <h3>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-h-[52px] w-full items-center gap-2 text-left text-sm font-semibold"
        >
          <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {t("title")}
            <span className="block truncate text-xs font-normal text-muted-foreground">{t("subtitle")}</span>
          </span>
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </h3>
      {open && (
        <div className="pb-5 pt-1">
          <SongSheets songId={song.id} title={song.title} artist={song.artist} isPro={isPro} />
        </div>
      )}
    </section>
  );
}
