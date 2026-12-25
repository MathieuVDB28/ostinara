/** La caisse du groupe : les comptes, en centimes d'euro. Calcul pur. */

export type CashKind = "expense" | "income" | "settlement";

export interface CashEntry {
  id: string;
  kind: CashKind;
  label: string | null;
  amountCents: number;
  /** AAAA-MM-JJ */
  occurredOn: string;
  /** Qui a paye, ou encaisse pour une recette. */
  personId: string;
  /** Entre qui on partage ; pour un remboursement, qui le recoit. */
  shares: { personId: string; amountCents: number }[];
  concert: { id: string; name: string } | null;
  createdBy: string | null;
  updatedAt: string;
}

export interface CashPerson {
  id: string;
  userId: string | null;
  /** null : compte supprime. */
  name: string | null;
  /** Toujours dans le groupe. */
  active: boolean;
}

export interface CashTransfer {
  from: string;
  to: string;
  amountCents: number;
}

export const CASH_LABEL_MAX = 120;
export const CASH_MAX_CENTS = 10_000_000;

/** « 12,50 », « 1 200 », « 45.5 » ; null si ce n'est pas un montant. */
export function parseAmount(value: string): number | null {
  const clean = value.replace(/[\s\u00a0\u202f€]/g, "").replace(",", ".");
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(clean)) return null;
  const [euros, cents = ""] = clean.split(".");
  const total = Number(euros) * 100 + Number(cents.padEnd(2, "0"));
  return total >= 1 && total <= CASH_MAX_CENTS ? total : null;
}

export function formatMoney(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(cents / 100);
}

/** Positif : le groupe lui doit. Negatif : il doit au groupe. La somme fait zero. */
export function cashBalances(entries: CashEntry[]): Map<string, number> {
  const balances = new Map<string, number>();
  const add = (id: string, cents: number) => balances.set(id, (balances.get(id) ?? 0) + cents);
  for (const entry of entries) {
    // Une recette, c'est l'inverse d'une depense : qui encaisse doit leur part aux autres.
    const sign = entry.kind === "income" ? -1 : 1;
    add(entry.personId, sign * entry.amountCents);
    for (const share of entry.shares) add(share.personId, -sign * share.amountCents);
  }
  return balances;
}

/**
 * Qui rembourse qui. D'abord les paires qui s'annulent, puis le plus gros
 * debiteur vers le plus gros crediteur. Pour n personnes, n - 1 virements au plus.
 */
export function settleUp(balances: Map<string, number>): CashTransfer[] {
  const left = [...balances].filter(([, cents]) => cents !== 0).map(([id, cents]) => ({ id, cents }));
  const transfers: CashTransfer[] = [];
  const pay = (from: (typeof left)[number], to: (typeof left)[number]) => {
    const amountCents = Math.min(-from.cents, to.cents);
    transfers.push({ from: from.id, to: to.id, amountCents });
    from.cents += amountCents;
    to.cents -= amountCents;
  };
  for (const debtor of left) {
    const match = debtor.cents < 0 ? left.find((other) => other.cents === -debtor.cents) : undefined;
    if (match) pay(debtor, match);
  }
  for (;;) {
    const debtor = left.reduce((min, entry) => (entry.cents < min.cents ? entry : min), { id: "", cents: 0 });
    const creditor = left.reduce((max, entry) => (entry.cents > max.cents ? entry : max), { id: "", cents: 0 });
    if (debtor.cents >= 0 || creditor.cents <= 0) return transfers;
    pay(debtor, creditor);
  }
}

/** Ce que chaque concert a rapporte, frais deduits ; dans l'ordre des lignes. */
export function concertTotals(entries: CashEntry[]): { id: string; name: string; incomeCents: number; expenseCents: number }[] {
  const totals = new Map<string, { id: string; name: string; incomeCents: number; expenseCents: number }>();
  for (const entry of entries) {
    if (!entry.concert || entry.kind === "settlement") continue;
    const total = totals.get(entry.concert.id) ?? { ...entry.concert, incomeCents: 0, expenseCents: 0 };
    if (entry.kind === "income") total.incomeCents += entry.amountCents;
    else total.expenseCents += entry.amountCents;
    totals.set(entry.concert.id, total);
  }
  return [...totals.values()];
}
