"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "@/lib/pdf";

/** « page » : la page entiere a l'ecran ; « width » : toute la largeur, on fait defiler. */
export type SheetFit = "page" | "width";

/** Au-dela, un iPhone refuse le canvas. */
const MAX_PIXELS = 12_000_000;

interface SheetPageProps {
  doc: PDFDocumentProxy;
  page: number;
  fit: SheetFit;
  label: string;
  onError: () => void;
}

/** Une page de partition, redessinee nette a chaque changement de taille. */
export function SheetPage({ doc, page, fit, label, onError }: SheetPageProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const failed = useRef(onError);
  useEffect(() => {
    failed.current = onError;
  }, [onError]);

  useEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);
      // En pleine largeur, la hauteur suit la page : elle ne doit pas relancer le dessin.
      setBox((old) => (old && old.width === width && (fit === "width" || old.height === height) ? old : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit]);

  useEffect(() => {
    if (!box || box.width === 0) return;
    let cancelled = false;
    let stop: (() => void) | null = null;
    (async () => {
      try {
        const sheet = await doc.getPage(page);
        if (cancelled) return;
        const natural = sheet.getViewport({ scale: 1 });
        const byWidth = box.width / natural.width;
        const scale = fit === "page" ? Math.min(byWidth, box.height / natural.height) : byWidth;
        if (scale <= 0) return;
        const area = natural.width * natural.height * scale * scale;
        const density = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(MAX_PIXELS / area));
        const viewport = sheet.getViewport({ scale: scale * density });
        // Un canvas neuf a chaque dessin : l'ancien reste affiche en attendant.
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(natural.width * scale)}px`;
        canvas.style.height = `${Math.floor(natural.height * scale)}px`;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("canvas");
        const task = sheet.render({ canvasContext: context, viewport });
        stop = () => task.cancel();
        await task.promise;
        if (!cancelled) holderRef.current?.replaceChildren(canvas);
      } catch (error) {
        if (cancelled) return;
        console.error("Error rendering sheet:", error);
        failed.current();
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [doc, page, fit, box]);

  return (
    <div ref={boxRef} className={fit === "page" ? "h-full w-full overflow-hidden" : "w-full"}>
      <div ref={holderRef} role="img" aria-label={label} className="flex justify-center" />
    </div>
  );
}
