import { useTranslations } from "next-intl";
import { USAGE_EVENTS, type UsageEvent, type UsageFeature } from "@/lib/usage-features";
import { USAGE_DAYS } from "./usage-days";

export interface UsageRow {
  feature: UsageFeature;
  totals: Partial<Record<UsageEvent, number>>;
}

/** Quelle fonction mene aux tarifs, puis a l'abonnement. Des totaux, personne derriere. */
export function UsageTable({ rows }: { rows: UsageRow[] }) {
  const t = useTranslations("staff.usage");
  return (
    <section className="mt-10 max-w-4xl">
      <h2 className="mb-1 border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        {t("title", { days: USAGE_DAYS })}
      </h2>
      <p className="py-3 text-sm text-muted-foreground">{t("hint")}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-semibold">{t("feature")}</th>
                {USAGE_EVENTS.map((event) => (
                  <th key={event} scope="col" className="px-2 py-2 text-right font-semibold">{t(`events.${event}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.feature}>
                  <th scope="row" className="py-2.5 pr-3 text-left font-semibold">{t(`features.${row.feature}`)}</th>
                  {USAGE_EVENTS.map((event) => (
                    <td key={event} className="tabular px-2 py-2.5 text-right">{row.totals[event] ?? 0}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
