"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import { deleteCashEntry, type BandCash } from "@/lib/actions/band-cash";
import { cashBalances, concertTotals, formatMoney, settleUp, type CashEntry } from "@/lib/band-cash";
import { CashEntryForm, type CashDraft } from "./cash-entry-form";
import { useCashNames } from "./use-cash-names";

const SECTION_TITLE =
  "border-b border-border pb-2 font-display text-[13px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground";
const PILL =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-border px-4 text-sm font-semibold transition-colors hover:bg-accent disabled:opacity-50";
const PAGE = 30;

interface BandCashViewProps {
  bandId: string;
  bandName: string;
  cash: BandCash;
  /** Les concerts du groupe, du plus recent au plus ancien. */
  concerts: { id: string; name: string }[];
  currentUserId: string;
  isAdmin: boolean;
  readOnly: boolean;
}

/** La caisse d'un groupe : les soldes, qui rembourse qui, et toutes les lignes. */
export function BandCashView({ bandId, bandName, cash, concerts, currentUserId, isAdmin, readOnly }: BandCashViewProps) {
  const t = useTranslations("cash");
  const locale = useIntlLocale();
  const router = useRouter();
  const nameOf = useCashNames(cash.people);
  const [draft, setDraft] = useState<CashDraft | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const balances = cashBalances(cash.entries);
  const transfers = settleUp(balances);
  const totals = concertTotals(cash.entries);
  const me = cash.people.find((person) => person.userId === currentUserId) ?? null;
  const people = cash.people.filter((person) => person.active || (balances.get(person.id) ?? 0) !== 0);
  const money = (cents: number) => formatMoney(cents, locale);
  const signed = (cents: number) => (cents > 0 ? `+${money(cents)}` : money(cents));
  const day = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  const remove = async (id: string) => {
    setDeleting(true);
    setError(null);
    const result = await deleteCashEntry(bandId, id).catch(() => null);
    setDeleting(false);
    setConfirming(null);
    if (result?.success) router.refresh();
    else setError(result?.error ?? t("form.failed"));
  };

  const describe = (entry: CashEntry) => {
    if (entry.kind === "settlement") return t("line.settlement", { from: nameOf(entry.personId), to: nameOf(entry.shares[0]?.personId ?? "") });
    const values = { name: nameOf(entry.personId), people: entry.shares.map((share) => nameOf(share.personId)).join(", ") };
    return entry.kind === "expense" ? t("line.expense", values) : t("line.income", values);
  };

  return (
    <div className="max-w-3xl space-y-8 pb-24">
      <div>
        <Link
          href={`/commu/groupes/${bandId}`}
          className="-ml-1 mb-3 inline-flex min-h-[36px] items-center gap-1 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {bandName}
        </Link>
        <h1 className="font-display text-[40px] font-extrabold uppercase leading-[0.9]">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("lead")}</p>
        {readOnly ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("readOnly")}</p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDraft({ kind: "expense" })}
              className="min-h-[44px] rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground hover:opacity-90"
            >
              {t("add.expense")}
            </button>
            <button type="button" onClick={() => setDraft({ kind: "income" })} className={PILL}>
              {t("add.income")}
            </button>
            {cash.people.length > 1 && (
              <button type="button" onClick={() => setDraft({ kind: "settlement" })} className={PILL}>
                {t("add.settlement")}
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {cash.entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <>
          <section>
            <h2 className={SECTION_TITLE}>{t("balances")}</h2>
            <ul>
              {people.map((person) => {
                const cents = balances.get(person.id) ?? 0;
                return (
                  <li key={person.id} className="flex min-h-[52px] items-center justify-between gap-3 border-b border-border py-2">
                    <span className="min-w-0 truncate text-sm font-semibold">
                      {nameOf(person.id)}
                      {person.id === me?.id && <span className="font-normal text-muted-foreground"> · {t("you")}</span>}
                      {!person.active && person.name && <span className="font-normal text-muted-foreground"> · {t("left")}</span>}
                    </span>
                    <span className={`tabular shrink-0 font-display text-xl font-bold ${cents < 0 ? "text-destructive" : cents > 0 ? "text-success" : "text-muted-foreground"}`}>
                      {signed(cents)}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="pt-2 text-xs text-muted-foreground">{t("balancesHint")}</p>
          </section>

          <section>
            <h2 className={SECTION_TITLE}>{t("settle")}</h2>
            {transfers.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">{t("allEven")}</p>
            ) : (
              <ul>
                {transfers.map((transfer) => (
                  <li key={`${transfer.from}:${transfer.to}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border py-3 text-sm">
                    <span className="flex min-w-0 flex-1 basis-40 items-center gap-1.5">
                      <span className="truncate font-semibold">{nameOf(transfer.from)}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-label={t("owes")} />
                      <span className="truncate font-semibold">{nameOf(transfer.to)}</span>
                    </span>
                    <span className="tabular font-display text-lg font-bold">{money(transfer.amountCents)}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => setDraft({ kind: "settlement", personId: transfer.from, toId: transfer.to, amountCents: transfer.amountCents })}
                        className={PILL}
                      >
                        {t("markPaid")}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {totals.length > 0 && (
            <section>
              <h2 className={SECTION_TITLE}>{t("byConcert")}</h2>
              <ul>
                {totals.map((total) => (
                  <li key={total.id} className="flex items-center justify-between gap-3 border-b border-border py-3">
                    <span className="min-w-0">
                      <Link href={`/setlists/${total.id}`} className="block truncate text-sm font-semibold hover:underline">
                        {total.name}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {t("concertDetail", { income: money(total.incomeCents), expense: money(total.expenseCents) })}
                      </span>
                    </span>
                    <span className="tabular shrink-0 font-display text-lg font-bold">{signed(total.incomeCents - total.expenseCents)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className={SECTION_TITLE}>{t("entries")}</h2>
            <ul>
              {cash.entries.slice(0, shown).map((entry) => {
                const canEdit = !readOnly && (isAdmin || entry.createdBy === currentUserId);
                return (
                  <li key={entry.id} className="border-b border-border py-3">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{entry.label ?? t("kind.settlement")}</p>
                        <p className="text-xs text-muted-foreground">{describe(entry)}</p>
                        <p className="text-xs text-muted-foreground">
                          {day(entry.occurredOn)}
                          {entry.concert && ` · ${entry.concert.name}`}
                        </p>
                      </div>
                      <span className="tabular shrink-0 font-display text-lg font-bold">
                        {entry.kind === "income" ? signed(entry.amountCents) : money(entry.amountCents)}
                      </span>
                    </div>
                    {canEdit &&
                      (confirming === entry.id ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="text-sm text-destructive">{t("deleteConfirm")}</span>
                          <button type="button" disabled={deleting} onClick={() => remove(entry.id)} className={`${PILL} text-destructive`}>
                            {t("delete")}
                          </button>
                          <button type="button" onClick={() => setConfirming(null)} className={PILL}>
                            {t("form.cancel")}
                          </button>
                        </div>
                      ) : (
                        <div className="-ml-2 mt-1 flex gap-1">
                          <button
                            type="button"
                            onClick={() => setDraft({ kind: entry.kind, entry })}
                            aria-label={t("editEntry", { label: entry.label ?? t("kind.settlement") })}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirming(entry.id)}
                            aria-label={t("deleteEntry", { label: entry.label ?? t("kind.settlement") })}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                  </li>
                );
              })}
            </ul>
            {cash.entries.length > shown && (
              <button type="button" onClick={() => setShown(shown + PAGE)} className={`${PILL} mt-3`}>
                {t("more")}
              </button>
            )}
          </section>
        </>
      )}

      {draft && (
        <CashEntryForm
          bandId={bandId}
          draft={draft}
          people={cash.people}
          nameOf={nameOf}
          myPersonId={me?.id ?? null}
          concerts={concerts}
          onClose={() => setDraft(null)}
          onSaved={() => {
            setDraft(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
