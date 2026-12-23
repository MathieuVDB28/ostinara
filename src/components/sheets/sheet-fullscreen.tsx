"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, MoveHorizontal, Smartphone, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useWakeLock } from "@/lib/hooks/use-wake-lock";
import type { PDFDocumentProxy } from "@/lib/pdf";
import { SheetPage, type SheetFit } from "./sheet-page";

const BUTTON =
  "inline-flex h-12 min-w-12 items-center justify-center rounded-full transition-colors hover:bg-accent disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

interface SheetFullscreenProps {
  doc: PDFDocumentProxy;
  name: string;
  page: number;
  onPage: (page: number) => void;
  onClose: () => void;
  onError: () => void;
}

/**
 * La partition en plein ecran : toucher a droite avance, a gauche recule. Les
 * fleches et Page suivante marchent aussi, c'est ce qu'envoient les pedales
 * Bluetooth. L'ecran reste allume ; le metronome continue derriere.
 */
export function SheetFullscreen({ doc, name, page, onPage, onClose, onError }: SheetFullscreenProps) {
  const t = useTranslations("sheets");
  const dialogRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // Un telephone couche ne montre une page entiere qu'en tout petit.
  const [fit, setFit] = useState<SheetFit>(() => (window.innerHeight < 500 ? "width" : "page"));
  const pages = doc.numPages;
  useWakeLock(true);

  const go = useCallback(
    (step: 1 | -1) => {
      const stage = stageRef.current;
      if (stage) {
        // En pleine largeur, on finit la page avant de tourner.
        const left = step === 1 ? stage.scrollHeight - stage.clientHeight - stage.scrollTop : stage.scrollTop;
        if (left > 8) {
          stage.scrollBy({ top: step * stage.clientHeight * 0.85, behavior: "smooth" });
          return;
        }
      }
      const next = page + step;
      if (next < 1 || next > pages) return;
      onPage(next);
      stage?.scrollTo({ top: 0 });
    },
    [onPage, page, pages]
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (["ArrowRight", "ArrowDown", "PageDown"].includes(event.key)) go(1);
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) go(-1);
      else return;
      // Avant les raccourcis de la page derriere.
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [go, onClose]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  const onStageClick = (event: MouseEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    go(event.clientX - left < width / 3 ? -1 : 1);
  };

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={name}
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex flex-col bg-background pt-[env(safe-area-inset-top)] outline-none"
    >
      <div ref={stageRef} onClick={onStageClick} className="min-h-0 flex-1 cursor-pointer overflow-y-auto">
        <SheetPage doc={doc} page={page} fit={fit} label={t("pageOf", { page, pages })} onError={onError} />
      </div>
      <div className="flex items-center gap-1 border-t border-border px-2 pb-[env(safe-area-inset-bottom)]">
        <button type="button" onClick={onClose} aria-label={t("close")} className={BUTTON}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
        <button
          type="button"
          onClick={() => setFit(fit === "page" ? "width" : "page")}
          aria-label={fit === "page" ? t("fitWidth") : t("fitPage")}
          title={fit === "page" ? t("fitWidth") : t("fitPage")}
          className={BUTTON}
        >
          {fit === "page" ? (
            <MoveHorizontal className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
        <button type="button" onClick={() => go(-1)} aria-label={t("previous")} className={BUTTON}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <span aria-live="polite" className="tabular min-w-12 text-center text-sm">
          {page} / {pages}
        </span>
        <button type="button" onClick={() => go(1)} aria-label={t("next")} className={BUTTON}>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>,
    document.body
  );
}
