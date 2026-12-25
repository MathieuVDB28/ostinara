"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import type { BandCash } from "@/lib/actions/band-cash";
import { cashBalances, formatMoney } from "@/lib/band-cash";

/** La caisse, sur la page du groupe : mon solde, et le reste a un geste. */
export function BandCashSection({ bandId, cash, currentUserId }: { bandId: string; cash: BandCash | null; currentUserId: string }) {
  const t = useTranslations("cash");
  const locale = useIntlLocale();
  if (!cash) return null;
  const me = cash.people.find((person) => person.userId === currentUserId);
  const mine = (me && cashBalances(cash.entries).get(me.id)) ?? 0;

  return (
    <section>
      <h2 className="border-b border-border pb-2 font-display text-[13px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
        {t("title")}
      </h2>
      <Link href={`/commu/groupes/${bandId}/caisse`} className="flex min-h-[56px] items-center gap-3 border-b border-border py-3 hover:bg-accent/50">
        <span className="min-w-0 flex-1 text-sm">
          {cash.entries.length === 0
            ? t("sectionEmpty")
            : mine === 0
              ? t("even")
              : mine > 0
                ? t("owedToYou", { amount: formatMoney(mine, locale) })
                : t("youOwe", { amount: formatMoney(-mine, locale) })}
        </span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      </Link>
    </section>
  );
}
