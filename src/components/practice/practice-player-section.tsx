"use client";

import dynamic from "next/dynamic";
import { ChevronDown, Repeat } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { usePracticeSession } from "@/components/providers/practice-session-provider";
import type { Song } from "@/types";

// Charge au premier depliage : la plupart des seances s'en passent.
const PracticePlayer = dynamic(() => import("./practice-player").then((m) => m.PracticePlayer), { ssr: false });

interface PracticePlayerSectionProps {
  song: Song;
  isPro: boolean;
  initiallyOpen?: boolean;
}

/** « Travailler un passage », replie sous le metronome de Jouer. */
export function PracticePlayerSection({ song, isPro, initiallyOpen = false }: PracticePlayerSectionProps) {
  const t = useTranslations("practice.player");
  const [open, setOpen] = useState(initiallyOpen);
  const ref = useRef<HTMLElement>(null);

  // Un tempo tenu dans le lecteur, chrono en cours : la modale de fin de
  // session le propose, le musicien confirme. Le plus haut l'emporte.
  const session = usePracticeSession();
  const bestBpm = useRef(0);
  useEffect(() => {
    bestBpm.current = 0;
  }, [session.isActive]);
  const onWorkedBpm = (bpm: number) => {
    if (!session.isActive || session.songId !== song.id || bpm <= bestBpm.current) return;
    bestBpm.current = bpm;
    session.setBpm(bpm);
  };

  useEffect(() => {
    if (initiallyOpen) ref.current?.scrollIntoView({ block: "start" });
  }, [initiallyOpen]);

  return (
    <section ref={ref} className="scroll-mt-20 border-y border-border">
      <h3>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-h-[52px] w-full items-center gap-2 text-left text-sm font-semibold"
        >
          <Repeat className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {t("title")}
            <span className="block truncate text-xs font-normal text-muted-foreground">{t("subtitle")}</span>
          </span>
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </h3>
      {open && (
        <div className="pb-5 pt-1">
          <PracticePlayer song={song} isPro={isPro} onWorkedBpm={onWorkedBpm} />
        </div>
      )}
    </section>
  );
}
