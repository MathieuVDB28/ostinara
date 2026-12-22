import { CalendarCheck, CircleCheck, Clock, Dumbbell, Gauge, Library, ListMusic, Pencil, TrendingUp, Video, type LucideIcon } from "lucide-react";
import type { GoalKind } from "@/types";

export const GOAL_ICONS: Record<GoalKind, LucideIcon> = {
  minutes: Clock,
  sessions: ListMusic,
  days: CalendarCheck,
  mastered: Library,
  song: CircleCheck,
  tempo: Gauge,
  exercise_tempo: Dumbbell,
  bpm: TrendingUp,
  covers: Video,
  free: Pencil,
};

/** La jauge en douze frettes, en pleine largeur. */
export function GoalFrets({ percent, label }: { percent: number; label: string }) {
  const filled = Math.round((percent / 100) * 12);
  return (
    <span className="grid grid-cols-12 gap-[3px]">
      <span className="sr-only">{label}</span>
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} aria-hidden="true" className={`h-2.5 rounded-[2px] ${i < filled ? "bg-primary" : "bg-muted"}`} />
      ))}
    </span>
  );
}

export const primaryButton =
  "flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-center font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50";
export const secondaryButton =
  "flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-border px-4 text-center font-semibold transition-colors hover:bg-accent disabled:opacity-50";
export const eyebrow = "font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground";
export const backLink = "flex min-h-[44px] items-center gap-1 self-start text-sm font-semibold text-muted-foreground hover:text-foreground";
