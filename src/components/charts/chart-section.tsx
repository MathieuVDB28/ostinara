"use client";

import dynamic from "next/dynamic";
import { ChevronDown, MicVocal } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

const ChartPanel = dynamic(() => import("./chart-panel").then((m) => m.ChartPanel), { ssr: false });

/** « Paroles et accords », replie sous la tab du morceau dans Jouer. */
export function ChartSection({ songId }: { songId: string }) {
  const t = useTranslations("charts");
  const [open, setOpen] = useState(false);

  return (
    <section className="border-t border-border">
      <h3>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-h-[52px] w-full items-center gap-2 text-left text-sm font-semibold"
        >
          <MicVocal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {t("title")}
            <span className="block truncate text-xs font-normal text-muted-foreground">{t("subtitle")}</span>
          </span>
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </h3>
      {open && (
        <div className="pb-5 pt-1">
          <ChartPanel target={{ songId }} />
        </div>
      )}
    </section>
  );
}
