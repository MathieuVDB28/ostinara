/**
 * Boucle et ralenti : les regles, sans lecteur ni base.
 *
 * La vitesse est un pourcentage de l'enregistrement ; la note ne change pas
 * (`preservesPitch`).
 */

export const MIN_SPEED = 40;
export const MAX_SPEED = 120;
export const SPEED_STEP = 5;
/** Meme minimum que la contrainte SQL de `song_loops`. */
export const MIN_LOOP_SECONDS = 0.5;

export interface Passage {
  start: number;
  end: number;
}

/** La vitesse qui remonte : +step % toutes les `every` boucles, de `from` a `to`. */
export interface SpeedRamp {
  from: number;
  to: number;
  step: number;
  every: number;
}

export const DEFAULT_SPEED_RAMP: SpeedRamp = { from: 70, to: 100, step: 5, every: 4 };

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));

export function clampSpeed(speed: number): number {
  return clamp(speed, MIN_SPEED, MAX_SPEED);
}

export function sanitizeSpeedRamp(ramp: SpeedRamp): SpeedRamp {
  const from = clampSpeed(ramp.from);
  return {
    from,
    to: Math.max(from, clampSpeed(ramp.to)),
    step: clamp(ramp.step, 1, 30),
    every: clamp(ramp.every, 1, 50),
  };
}

/** La vitesse apres `loops` boucles finies depuis le depart de la montee. */
export function rampSpeed(loops: number, ramp: SpeedRamp): number {
  return Math.min(ramp.to, ramp.from + Math.floor(loops / ramp.every) * ramp.step);
}

/** Combien de boucles avant le prochain palier ; null une fois en haut. */
export function loopsToNextStep(loops: number, ramp: SpeedRamp): number | null {
  return rampSpeed(loops, ramp) >= ramp.to ? null : ramp.every - (loops % ramp.every);
}

/** Un passage valable, dans l'ordre et dans la duree ; null s'il est trop court. */
export function toPassage(a: number, b: number, duration: number | null): Passage | null {
  const max = duration ?? Number.POSITIVE_INFINITY;
  const round = (value: number) => Math.round(Math.min(max, Math.max(0, value)) * 100) / 100;
  const start = round(Math.min(a, b));
  const end = round(Math.max(a, b));
  return end - start >= MIN_LOOP_SECONDS ? { start, end } : null;
}

/** La vitesse en BPM, quand le tempo de l'enregistrement est connu. */
export function speedToBpm(speed: number, recordingBpm: number | null): number | null {
  return recordingBpm ? Math.round((recordingBpm * speed) / 100) : null;
}
