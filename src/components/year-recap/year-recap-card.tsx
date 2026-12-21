import Link from "next/link";
import { useTranslations } from "next-intl";
import type { YearRecapActivityMetadata } from "@/lib/year-recap";

/* Les couleurs figees du bilan (voir year-recap-stories.tsx). */
const INK = "#1c1a17";
const PAPER = "#f6f4f1";
const AMBER_LIGHT = "#e0a34a";
const SAND = "#d9cfbf";

/**
 * Le bilan de l'annee tel que les amis le voient dans le feed : l'annee,
 * trois chiffres et le morceau de l'annee. Sa propre carte ouvre les stories.
 */
export function YearRecapCard({ meta, isOwn }: { meta: YearRecapActivityMetadata; isOwn: boolean }) {
  const t = useTranslations("yearRecap");
  const hours = Math.floor(meta.minutes / 60);
  const content = (
    <div className="flex flex-col gap-4 rounded-[20px] p-5" style={{ background: INK, color: PAPER }}>
      <span className="font-display text-6xl font-bold leading-[0.9]" style={{ color: AMBER_LIGHT }}>{meta.year}</span>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <div className="font-display text-4xl font-bold leading-none">
            {hours > 0 ? t("duration.hours", { hours }) : t("duration.minutes", { minutes: meta.minutes })}
          </div>
          <div className="mt-1 text-xs" style={{ color: SAND }}>{t("card.played")}</div>
        </div>
        <div>
          <div className="font-display text-4xl font-bold leading-none">+{meta.bpm_gained}</div>
          <div className="mt-1 text-xs" style={{ color: SAND }}>{t("card.bpm")}</div>
        </div>
        <div>
          <div className="font-display text-4xl font-bold leading-none">{meta.mastered}</div>
          <div className="mt-1 text-xs" style={{ color: SAND }}>{t("card.mastered")}</div>
        </div>
      </div>
      {meta.song_title && <p className="truncate text-sm">{t("card.song", { title: meta.song_title })}</p>}
    </div>
  );

  return (
    <div className="px-4 sm:px-0">
      {isOwn ? (
        <Link href={`/bilan/${meta.year}`} className="block transition-opacity hover:opacity-95">
          {content}
        </Link>
      ) : (
        content
      )}
    </div>
  );
}
