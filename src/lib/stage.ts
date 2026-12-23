/**
 * Le mode scene, cote calcul : les feuilles d'une setlist et la vitesse de
 * defilement. Pur, partage entre la page (serveur) et l'ecran.
 */
import type { ChartTarget, PlayedSection } from "@/types";

export const MIN_SCROLL_SECONDS = 20;
export const MAX_SCROLL_SECONDS = 3600;

/** Une feuille, avec mes reglages de lecture sur elle. */
export interface StageSheet {
  target: ChartTarget;
  content: string;
  transpose: number;
  /** Ma duree de defilement ; null : celle que l'app calcule. */
  scrollSeconds: number | null;
}

export interface StageSlide {
  id: string;
  /** La partie de la setlist qui commence ici (« Rappel »), et sa note. */
  section: { name: string; notes: string | null } | null;
  title: string;
  artist: string | null;
  keyNote: number | null;
  keyMode: "major" | "minor" | null;
  bpm: number | null;
  capo: number | null;
  tuning: string | null;
  structure: PlayedSection[];
  /** La note de la ligne de setlist, puis ma note de poste. */
  notes: string | null;
  myNote: string | null;
  durationSeconds: number | null;
  band: StageSheet | null;
  mine: StageSheet | null;
  /** J'ai choisi ma feuille plutot que celle du groupe. */
  preferMine: boolean;
}

export interface Stage {
  setlistId: string;
  name: string;
  bandName: string | null;
  slides: StageSlide[];
}

export function clampSeconds(value: number): number {
  return Math.min(MAX_SCROLL_SECONDS, Math.max(MIN_SCROLL_SECONDS, Math.round(value)));
}

/**
 * Le temps de derouler la feuille : la duree du morceau si on la connait, sinon
 * sa structure au tempo, sinon deux mesures par ligne chantee.
 */
export function defaultScrollSeconds(
  slide: Pick<StageSlide, "durationSeconds" | "bpm" | "structure">,
  content: string
): number {
  if (slide.durationSeconds) return clampSeconds(slide.durationSeconds);
  const beat = 60 / (slide.bpm || 100);
  const measures = slide.structure.reduce(
    (sum, section) => sum + Math.max(1, section.endMeasure - section.startMeasure + 1),
    0
  );
  if (measures > 0) return clampSeconds(measures * 4 * beat);
  const lines = content.split("\n").filter((line) => line.trim()).length;
  return clampSeconds(lines * 8 * beat);
}

/** Un cran plus vite ou plus lent : 5 %, deux secondes au moins. */
export function nudgeSeconds(seconds: number, faster: boolean): number {
  const step = Math.max(2, seconds * 0.05);
  return clampSeconds(faster ? seconds - step : seconds + step);
}

export function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
}

export function stageHref(setlistId: string): string {
  return `/scene/${setlistId}`;
}
