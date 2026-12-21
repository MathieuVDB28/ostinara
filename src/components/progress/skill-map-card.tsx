"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Play, Plus } from "lucide-react";
import { instrumentLabel } from "@/lib/instruments";
import type { SkillMap } from "@/lib/skill-map";

/*
 * La carte des competences d'un instrument (lib/skill-map.ts) : une ligne
 * par categorie d'exercice, du plus fort au plus faible, jauge en douze
 * frettes (style Atelier), puis la categorie a travailler et un exercice.
 */

function Frets({ score }: { score: number }) {
  const filled = Math.round((score / 100) * 12);
  return (
    <span className="grid w-[120px] shrink-0 grid-cols-12 gap-[2px]" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className={`h-2.5 rounded-[2px] ${i < filled ? "bg-primary" : "bg-muted"}`} />
      ))}
    </span>
  );
}

export function SkillMapCard({
  map,
  showInstrument = false,
  onLaunch,
  onCreate,
}: {
  map: SkillMap;
  showInstrument?: boolean;
  /** Dans Jouer : ouvrir l'exercice sur place. Sinon, un lien vers Jouer. */
  onLaunch?: (exerciseId: string) => void;
  onCreate?: () => void;
}) {
  const t = useTranslations("skillMap");
  const te = useTranslations("enums");
  const category = (c: string) => te(`exerciseCategory.${c}` as Parameters<typeof te>[0]);
  const anyPracticed = map.skills.some((s) => s.practiced);
  const suggestion = map.suggestion;

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      {showInstrument && (
        <h3 className="text-[15px] font-bold">
          {t("instrumentTitle", { instrument: instrumentLabel({ instrument: map.instrument, custom_label: null }, te) })}
        </h3>
      )}

      {!anyPracticed && <p className="text-sm text-muted-foreground">{t("empty")}</p>}

      <ul className="flex flex-col">
        {map.skills.map((skill, i) => (
          <li
            key={skill.category}
            className={`flex items-center gap-3 py-2 ${i < map.skills.length - 1 ? "border-b border-border" : ""}`}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{category(skill.category)}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {skill.practiced
                  ? [
                      t("minutes", { minutes: skill.minutes }),
                      skill.tempo !== null ? t("tempo", { percent: Math.round(skill.tempo * 100) }) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : t("notPracticed")}
              </span>
            </span>
            <Frets score={skill.score} />
            <span className="tabular w-8 shrink-0 text-right font-display text-xl font-bold leading-none" aria-label={t("score", { score: skill.score })}>
              {skill.score}
            </span>
          </li>
        ))}
      </ul>

      {suggestion && (
        <div className="flex flex-col gap-2 rounded-xl bg-accent px-3.5 py-3">
          <span className="text-sm font-semibold">{t("toWork", { category: category(suggestion.category) })}</span>
          {suggestion.exercise ? (
            onLaunch ? (
              <button
                type="button"
                onClick={() => onLaunch(suggestion.exercise!.id)}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground hover:opacity-90"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                {t("launch", { exercise: suggestion.exercise.name })}
              </button>
            ) : (
              <Link
                href={`/jouer?exercise=${suggestion.exercise.id}`}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground hover:opacity-90"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                {t("launch", { exercise: suggestion.exercise.name })}
              </Link>
            )
          ) : (
            <>
              <span className="text-xs text-muted-foreground">{t("noExercise", { category: category(suggestion.category).toLowerCase() })}</span>
              {onCreate && (
                <button
                  type="button"
                  onClick={onCreate}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-background"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("create")}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** Dans le Profil : une carte par instrument joue, et la regle. */
export function ProfileSkillMaps({ maps }: { maps: SkillMap[] }) {
  const t = useTranslations("skillMap");
  if (maps.length === 0) return null;
  return (
    <section aria-labelledby="skill-maps" className="flex flex-col gap-3">
      <h2 id="skill-maps" className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        {t("title")}
      </h2>
      {maps.map((map) => (
        <SkillMapCard key={map.instrument} map={map} showInstrument={maps.length > 1} />
      ))}
      <details className="px-1 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-semibold text-foreground">{t("howTitle")}</summary>
        <p className="mt-1.5 leading-relaxed">{t("rules")}</p>
      </details>
    </section>
  );
}
