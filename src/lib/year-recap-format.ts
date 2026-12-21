import type { Translator } from "@/i18n/types";
import type { RecapHighlight } from "@/lib/year-recap";

/**
 * Les grands chiffres du bilan mis en mots, pour les stories (client) et
 * l'image a partager (serveur) : chacun passe son t() du namespace yearRecap.
 */
type YearRecapT = Translator<"yearRecap">;

/** « 14 h 20 », « 45 min ». */
export function formatRecapDuration(minutes: number, t: YearRecapT): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("duration.minutes", { minutes: rest });
  if (rest === 0) return t("duration.hours", { hours });
  return t("duration.hoursMinutes", { hours, minutes: String(rest).padStart(2, "0") });
}

/** Les heures pleines au-dela d'une heure (« 112 h »), sinon les minutes. */
export function formatRecapHours(minutes: number, t: YearRecapT): string {
  return minutes >= 60 ? t("duration.hours", { hours: Math.floor(minutes / 60) }) : t("duration.minutes", { minutes });
}

export function formatHighlight(kind: RecapHighlight, value: number, t: YearRecapT): { value: string; label: string } {
  switch (kind) {
    case "played":
      return { value: formatRecapHours(value, t), label: t("end.played") };
    case "bpm":
      return { value: `+${value}`, label: t("end.bpm") };
    case "mastered":
      return { value: String(value), label: t("end.mastered", { count: value }) };
    case "streak":
      return { value: t("duration.daysShort", { count: value }), label: t("end.streak") };
    case "sessions":
      return { value: String(value), label: t("end.sessions", { count: value }) };
    case "days":
      return { value: String(value), label: t("end.days", { count: value }) };
  }
}
