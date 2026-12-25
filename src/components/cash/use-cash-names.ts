import { useTranslations } from "next-intl";
import type { CashPerson } from "@/lib/band-cash";

/** Le nom de chacun dans les comptes ; un compte supprime devient « Ancien membre ». */
export function useCashNames(people: CashPerson[]): (id: string) => string {
  const t = useTranslations("cash");
  const gone = people.filter((person) => person.name === null);
  const names = new Map(
    people.map((person) => [
      person.id,
      person.name ?? (gone.length > 1 ? t("formerNumbered", { number: gone.indexOf(person) + 1 }) : t("former")),
    ])
  );
  return (id) => names.get(id) ?? t("former");
}
