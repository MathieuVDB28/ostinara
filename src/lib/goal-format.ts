import type { Translator } from "@/i18n/types";
import type { Goal, GoalKind, GoalPeriodKind } from "@/types";

/* La mise en mots des objectifs, partagee par la liste, la fiche et le formulaire. */

export type GoalsT = Translator<"goals">;

export type NamedGoal = Pick<Goal, "kind" | "target_value" | "title" | "item_title" | "period_kind" | "start_date" | "end_date">;

const utc = (day: string) => new Date(`${day}T00:00:00Z`);

export function goalDate(day: string, locale: string, year = false): string {
  const label = utc(day).toLocaleDateString(locale, { day: "numeric", month: "long", ...(year ? { year: "numeric" as const } : {}), timeZone: "UTC" });
  // Intl ecrit « 1 janvier » ; en francais, on dit « 1er janvier ».
  return locale.startsWith("fr") ? label.replace(/^1 /, "1er ") : label;
}

export function goalDuration(minutes: number, t: GoalsT): string {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return t("duration.minutes", { minutes: rest });
  if (rest === 0) return t("duration.hours", { hours });
  return t("duration.both", { hours, minutes: String(rest).padStart(2, "0") });
}

/** « 14 h 20 », « 12 jours », « 84 BPM ». */
export function goalAmount(kind: GoalKind, value: number, t: GoalsT): string {
  if (kind === "minutes") return goalDuration(value, t);
  return t("amount", { value, unit: goalUnit(kind, value, t) });
}

export function goalUnit(kind: GoalKind, count: number, t: GoalsT): string {
  switch (kind) {
    case "minutes": return t("unit.hours");
    case "sessions": return t("unit.sessions", { count });
    case "days": return t("unit.days", { count });
    case "mastered": return t("unit.songs", { count });
    case "covers": return t("unit.covers", { count });
    default: return t("unit.bpm");
  }
}

/** « janvier 2027 », « 1er trimestre 2027 », « 2027 ». */
export function periodLabel(period: { kind: GoalPeriodKind; start: string }, locale: string, t: GoalsT): string {
  const year = period.start.slice(0, 4);
  if (period.kind === "year") return year;
  if (period.kind === "quarter") return t("quarter", { quarter: quarterOf(period.start), year });
  return utc(period.start).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
}

const quarterOf = (day: string) => String(Math.ceil(Number(day.slice(5, 7)) / 3));

/** « Jouer 20 h en janvier » ; l'annee n'est dite que si ce n'est pas celle en cours. */
export function goalName(goal: NamedGoal, today: string, locale: string, t: GoalsT): string {
  const year = goal.start_date.slice(0, 4);
  const other = year !== today.slice(0, 4);
  const when =
    goal.period_kind === "month"
      ? t("when.month", { month: utc(goal.start_date).toLocaleDateString(locale, { month: "long", ...(other ? { year: "numeric" as const } : {}), timeZone: "UTC" }) })
      : goal.period_kind === "quarter"
        ? t("when.quarter", { quarter: quarterOf(goal.start_date), year: other ? ` ${year}` : "" })
        : goal.period_kind === "year"
          ? t("when.year", { year })
          : "";
  const count = goal.target_value;
  switch (goal.kind) {
    case "minutes": return t("name.minutes", { duration: goalDuration(count, t), when });
    case "sessions": return t("name.sessions", { count, when });
    case "days": return t("name.days", { count, when });
    case "mastered": return t("name.mastered", { count, when });
    case "bpm": return t("name.bpm", { count, when });
    case "covers": return t("name.covers", { count, when });
    case "song": return t("name.song", { title: goal.item_title ?? "" });
    case "tempo":
    case "exercise_tempo": return t("name.tempo", { title: goal.item_title ?? "", bpm: count });
    case "free": return goal.title ?? "";
  }
}
