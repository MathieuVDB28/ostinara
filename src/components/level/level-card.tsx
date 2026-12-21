import Link from "next/link";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { instrumentLabel } from "@/lib/instruments";
import type { LevelInfo } from "@/lib/level";
import type { Instrument } from "@/types";

/*
 * Le niveau d'un instrument (lib/level.ts) : le numero dans un carre ambre,
 * la jauge jusqu'au suivant. Sur l'accueil et dans le Profil ; dans le
 * bilan de session, avec ce que la session vient de rapporter.
 */

const pct = (value: number, span: number) => `${Math.min(100, Math.max(0, Math.round((value / span) * 100)))}%`;

export function LevelCard({ instrument, info, href }: { instrument: Instrument; info: LevelInfo; href?: string }) {
  const t = useTranslations("level");
  const te = useTranslations("enums");
  const label = instrumentLabel({ instrument, custom_label: null }, te);
  const body = (
    <>
      <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] bg-primary font-display text-[28px] font-bold text-primary-foreground">
        {info.level}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-bold">{t("label", { instrument: label, level: info.level })}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{t("toNext", { next: info.level + 1, points: info.remaining })}</span>
        </span>
        <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <span className="block h-full rounded-full bg-primary" style={{ width: pct(info.intoLevel, info.span) }} />
        </span>
      </span>
    </>
  );
  const className = "flex items-center gap-3.5 rounded-2xl border border-border bg-card px-4 py-3.5";
  return href ? (
    <Link href={href} className={`${className} transition-colors hover:bg-accent`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Dans le bilan de session : avant (plein) et apres (clair) sur la meme jauge. */
export function LevelGainCard({
  instrument,
  before,
  after,
  gained,
}: {
  instrument: Instrument;
  before: LevelInfo;
  after: LevelInfo;
  gained: number;
}) {
  const t = useTranslations("level");
  const te = useTranslations("enums");
  const label = instrumentLabel({ instrument, custom_label: null }, te);
  const levelUp = after.level > before.level;
  const start = levelUp ? 0 : before.intoLevel;

  return (
    <div className={`flex flex-col gap-2 rounded-2xl border bg-card px-4 py-3.5 ${levelUp ? "border-primary" : "border-border"}`}>
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-semibold">{t("label", { instrument: label, level: after.level })}</span>
        <span className="font-bold text-success">{t("gained", { points: gained })}</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary/45" style={{ width: pct(after.intoLevel, after.span) }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: pct(start, after.span) }} />
      </div>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {levelUp && <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
        {levelUp ? `${t("levelUp", { level: after.level })} ` : ""}
        {t("nextIn", { next: after.level + 1, points: after.remaining })}
      </span>
    </div>
  );
}

/** Dans le Profil : un niveau par instrument joue, d'ou viennent les points, et la regle. */
export function ProfileLevels({ levels }: { levels: { instrument: Instrument; info: LevelInfo; breakdown: { minutes: number; bpm: number; mastered: number; weeks: number } }[] }) {
  const t = useTranslations("level");
  if (levels.length === 0) return null;
  return (
    <section aria-labelledby="profile-levels" className="flex flex-col gap-3">
      <h2 id="profile-levels" className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        {t("profileTitle")}
      </h2>
      {levels.map(({ instrument, info, breakdown }) => (
        <div key={instrument} className="flex flex-col gap-1.5">
          <LevelCard instrument={instrument} info={info} />
          <p className="px-1 text-xs text-muted-foreground">
            {t("breakdown", breakdown)} · {t("total", { points: info.points })}
          </p>
        </div>
      ))}
      <details className="px-1 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-semibold text-foreground">{t("howTitle")}</summary>
        <p className="mt-1.5 leading-relaxed">{t("rules")}</p>
      </details>
    </section>
  );
}
