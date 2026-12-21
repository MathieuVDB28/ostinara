/**
 * La carte des competences : un score sur 100 par categorie d'exercice
 * (gammes, rythme, slap…), pour chaque instrument.
 *
 * - Regularite : minutes passees sur la categorie ces 8 dernieres
 *   semaines, 120 min (15 par semaine) valant le plein.
 * - Tempo : pour chaque exercice travaille de la categorie, le meilleur
 *   BPM ramene entre son tempo de depart et son tempo cible ; la moyenne.
 *
 * Le score est la moyenne des deux moities disponibles : une categorie sans
 * exercice a tempo se juge sur la regularite seule. Jamais travaillee : 0.
 * Ce module ne lit pas la base (lib/skill-map-server.ts le fait).
 */

import { EXERCISE_CATEGORIES, exerciseFitsInstrument } from "@/lib/instruments";
import type { ExerciseCategory, Instrument } from "@/types";

export const SKILL_WINDOW_DAYS = 56;
export const SKILL_FULL_MINUTES = 120;

export interface SkillExercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  instruments: Instrument[];
  starting_bpm: number | null;
  target_bpm: number | null;
  is_system: boolean;
  /** Meilleur tempo tenu, s'il a ete travaille. */
  best_bpm: number | null;
}

export interface SkillMinutes {
  category: ExerciseCategory;
  instrument: Instrument;
  minutes: number;
}

export interface SkillScore {
  category: ExerciseCategory;
  score: number;
  minutes: number;
  /** 0 a 1, ou null sans exercice a tempo travaille. */
  tempo: number | null;
  practiced: boolean;
}

export interface SkillMap {
  instrument: Instrument;
  /** Du plus fort au plus faible. */
  skills: SkillScore[];
  /** La categorie la plus faible, et un exercice pour la travailler. */
  suggestion: { category: ExerciseCategory; exercise: { id: string; name: string } | null } | null;
}

function tempoRatio(exercise: SkillExercise): number | null {
  if (!exercise.best_bpm || !exercise.target_bpm) return null;
  const start = exercise.starting_bpm ?? Math.round(exercise.target_bpm * 0.6);
  if (exercise.target_bpm <= start) return exercise.best_bpm >= exercise.target_bpm ? 1 : 0;
  return Math.min(1, Math.max(0, (exercise.best_bpm - start) / (exercise.target_bpm - start)));
}

export function buildSkillMap(instrument: Instrument, exercises: SkillExercise[], minutes: SkillMinutes[]): SkillMap {
  const categories = EXERCISE_CATEGORIES[instrument];
  const mine = exercises.filter((e) => exerciseFitsInstrument(e, instrument));

  const skills: SkillScore[] = categories.map((category) => {
    const played = minutes
      .filter((m) => m.category === category && m.instrument === instrument)
      .reduce((sum, m) => sum + m.minutes, 0);
    const ratios = mine
      .filter((e) => e.category === category)
      .map(tempoRatio)
      .filter((r): r is number => r !== null);
    const tempo = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : null;
    const regularity = Math.min(1, played / SKILL_FULL_MINUTES);
    const parts = tempo === null ? [regularity] : [regularity, tempo];
    const practiced = played > 0 || ratios.length > 0;
    return {
      category,
      score: practiced ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : 0,
      minutes: played,
      tempo,
      practiced,
    };
  });

  const sorted = [...skills].sort((a, b) => b.score - a.score || categories.indexOf(a.category) - categories.indexOf(b.category));
  const weakest = [...skills].sort((a, b) => a.score - b.score || categories.indexOf(a.category) - categories.indexOf(b.category))[0];

  let suggestion: SkillMap["suggestion"] = null;
  if (weakest) {
    const candidates = mine.filter((e) => e.category === weakest.category);
    // Un exercice deja commence d'abord (le moins avance), sinon un exercice de l'app.
    const started = candidates
      .filter((e) => tempoRatio(e) !== null && tempoRatio(e)! < 1)
      .sort((a, b) => tempoRatio(a)! - tempoRatio(b)!)[0];
    const fresh = candidates.filter((e) => !e.best_bpm).sort((a, b) => Number(b.is_system) - Number(a.is_system))[0];
    const pick = started ?? fresh ?? candidates[0] ?? null;
    suggestion = { category: weakest.category, exercise: pick ? { id: pick.id, name: pick.name } : null };
  }

  return { instrument, skills: sorted, suggestion };
}
