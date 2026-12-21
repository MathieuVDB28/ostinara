"use client";

import { useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";

/*
 * Ce que partagent les stories des bilans (annee, mois, semaine) : la
 * coque plein ecran (avancement, fermeture, zones de navigation, clavier)
 * et les briques des ecrans.
 *
 * Les couleurs sont celles de la charte (globals.css), figees : un bilan se
 * regarde et se partage pareil en theme clair et sombre. Fond d'encre,
 * ambre, papier et vert alternent d'un ecran a l'autre.
 */
export const INK = "#1c1a17";
export const PAPER = "#f6f4f1";
export const AMBER = "#8a5214";
export const AMBER_LIGHT = "#e0a34a";
export const GREEN = "#2f6b3c";
export const SAND = "#d9cfbf";

export type StoryTheme = { bg: string; fg: string };
export const THEME_INK: StoryTheme = { bg: INK, fg: PAPER };
export const THEME_AMBER: StoryTheme = { bg: AMBER, fg: "#ffffff" };
export const THEME_PAPER: StoryTheme = { bg: PAPER, fg: INK };
export const THEME_GREEN: StoryTheme = { bg: GREEN, fg: "#ffffff" };

export function StoriesFrame({
  count,
  index,
  onIndex,
  theme,
  label,
  brand,
  interactive,
  contentKey,
  children,
}: {
  count: number;
  index: number;
  onIndex: (index: number) => void;
  theme: StoryTheme;
  label: string;
  brand: string;
  /** Ecran avec des boutons : pas de zones de navigation par-dessus. */
  interactive: boolean;
  contentKey: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("yearRecap");
  const router = useRouter();
  const light = theme.bg === PAPER;

  const next = useCallback(() => onIndex(Math.min(index + 1, count - 1)), [index, count, onIndex]);
  const previous = useCallback(() => onIndex(Math.max(index - 1, 0)), [index, onIndex]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") previous();
      else if (event.key === "Escape") router.push("/accueil");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, previous, router]);

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-center"
      style={{ background: theme.bg, color: theme.fg }}
      role="region"
      aria-label={label}
    >
      <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden">
        {/* Avancement et fermeture */}
        <div className="absolute inset-x-3 top-[calc(env(safe-area-inset-top)+10px)] z-30 flex flex-col gap-2">
          <div className="flex gap-1">
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onIndex(i)}
                aria-label={t("nav.screen", { number: i + 1 })}
                aria-current={i === index ? "step" : undefined}
                className="flex h-5 flex-1 items-center"
              >
                <span
                  className="block h-[3px] w-full rounded-full"
                  style={{
                    background:
                      i <= index
                        ? light ? INK : "#ffffff"
                        : light ? "rgba(28,26,23,0.2)" : "rgba(255,255,255,0.35)",
                  }}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-bold">{brand}</span>
            <Link
              href="/accueil"
              aria-label={t("nav.close")}
              className="flex h-11 w-11 items-center justify-center rounded-full"
            >
              <X className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Zones de navigation : un tiers a gauche pour revenir, le reste pour avancer. */}
        {!interactive && (
          <>
            <button
              type="button"
              onClick={previous}
              aria-label={t("nav.previous")}
              className="absolute bottom-0 left-0 top-24 z-10 w-[35%] cursor-w-resize"
            />
            <button
              type="button"
              onClick={next}
              aria-label={t("nav.next")}
              className="absolute bottom-0 right-0 top-24 z-10 w-[65%] cursor-e-resize"
            />
          </>
        )}

        <div
          key={contentKey}
          className="relative flex flex-1 flex-col justify-center gap-[18px] overflow-y-auto px-7 pb-12 pt-28 recap-rise"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export function Eyebrow({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <span className="text-xs font-bold uppercase tracking-[0.1em]" style={color ? { color } : undefined}>
      {children}
    </span>
  );
}

export function Big({ children, size, color }: { children: React.ReactNode; size: number; color?: string }) {
  return (
    <span className="font-display font-bold leading-[0.9]" style={{ fontSize: size, color }}>
      {children}
    </span>
  );
}

export function Stat({ value, label, size = 52 }: { value: React.ReactNode; label: string; size?: number }) {
  return (
    <div className="min-w-0">
      <div className="font-display font-bold leading-[0.9]" style={{ fontSize: size }}>{value}</div>
      <div className="mt-1 text-sm">{label}</div>
    </div>
  );
}

/** « 2 mars » : un jour YYYY-MM-DD, sans decalage de fuseau. */
export function formatDay(day: string, locale: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: "UTC" });
}
