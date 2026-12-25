"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { saveCashEntry } from "@/lib/actions/band-cash";
import { CASH_LABEL_MAX, parseAmount, type CashEntry, type CashKind, type CashPerson } from "@/lib/band-cash";

const FIELD = "min-h-[44px] w-full rounded-xl border border-input bg-background px-3 text-base focus:border-primary";
const LABEL = "mb-1 block text-sm font-medium";

export interface CashDraft {
  kind: CashKind;
  entry?: CashEntry;
  /** Un remboursement propose par l'app. */
  personId?: string;
  toId?: string;
  amountCents?: number;
}

interface CashEntryFormProps {
  bandId: string;
  draft: CashDraft;
  people: CashPerson[];
  nameOf: (id: string) => string;
  myPersonId: string | null;
  concerts: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}

/** La date du jour chez l'utilisateur, AAAA-MM-JJ. */
function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Une depense, une recette ou un remboursement. */
export function CashEntryForm({ bandId, draft, people, nameOf, myPersonId, concerts, onClose, onSaved }: CashEntryFormProps) {
  const t = useTranslations("cash.form");
  const { entry, kind } = draft;
  const settlement = kind === "settlement";
  // Ceux qui sont partis ne reviennent que la ou ils comptent deja.
  const involved = new Set([entry?.personId, draft.personId, draft.toId, ...(entry?.shares.map((share) => share.personId) ?? [])]);
  const choices = people.filter((person) => person.active || settlement || involved.has(person.id));
  const firstOther = (id: string) => choices.find((person) => person.id !== id)?.id ?? "";

  const startPerson = entry?.personId ?? draft.personId ?? myPersonId ?? choices[0]?.id ?? "";
  const [label, setLabel] = useState(entry?.label ?? "");
  const [amount, setAmount] = useState(() => {
    const cents = entry?.amountCents ?? draft.amountCents;
    return cents ? (cents / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") : "";
  });
  const [date, setDate] = useState(() => entry?.occurredOn ?? today());
  const [personId, setPersonId] = useState(startPerson);
  const [toId, setToId] = useState((settlement ? entry?.shares[0]?.personId : undefined) ?? draft.toId ?? firstOther(startPerson));
  const [shared, setShared] = useState<Set<string>>(
    () => new Set(entry ? entry.shares.map((share) => share.personId) : choices.filter((person) => person.active).map((person) => person.id))
  );
  const [concertId, setConcertId] = useState(entry?.concert?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const amountCents = parseAmount(amount);
    if (!amountCents) return setError(t("badAmount"));
    if (settlement && personId === toId) return setError(t("samePerson"));
    if (!settlement && shared.size === 0) return setError(t("nobody"));
    setSaving(true);
    setError(null);
    try {
      const result = await saveCashEntry(bandId, {
        id: entry?.id,
        expectedUpdatedAt: entry?.updatedAt,
        kind,
        label,
        amountCents,
        occurredOn: date,
        personId,
        peopleIds: settlement ? [toId] : [...shared],
        concertId: settlement ? null : concertId || null,
      });
      if (result.success) onSaved();
      else setError(result.error ?? t("failed"));
    } catch {
      setError(t("failed"));
    } finally {
      setSaving(false);
    }
  };

  const personSelect = (id: string, value: string, onChange: (value: string) => void) => (
    <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={FIELD}>
      {choices.map((person) => (
        <option key={person.id} value={person.id}>
          {nameOf(person.id)}
        </option>
      ))}
    </select>
  );

  // Le concert deja choisi reste proposable, meme sorti de la liste.
  const concertChoices =
    entry?.concert && !concerts.some((concert) => concert.id === entry.concert!.id) ? [entry.concert, ...concerts] : concerts;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cash-form-title"
        className="relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-md"
      >
        <h2 id="cash-form-title" className="font-display text-3xl font-extrabold uppercase leading-none">
          {entry ? t("edit") : t(`title.${kind}`)}
        </h2>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="cash-amount" className={LABEL}>
              {t("amount")}
            </label>
            <input
              id="cash-amount"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              placeholder="0,00"
              className={`${FIELD} tabular font-display text-2xl font-bold`}
            />
          </div>
          {!settlement && (
            <div>
              <label htmlFor="cash-label" className={LABEL}>
                {t("label")}
              </label>
              <input
                id="cash-label"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                maxLength={CASH_LABEL_MAX}
                required
                placeholder={t(`labelPlaceholder.${kind}`)}
                className={FIELD}
              />
            </div>
          )}
          <div>
            <label htmlFor="cash-person" className={LABEL}>
              {t(`person.${kind}`)}
            </label>
            {personSelect("cash-person", personId, setPersonId)}
          </div>
          {settlement ? (
            <div>
              <label htmlFor="cash-to" className={LABEL}>
                {t("to")}
              </label>
              {personSelect("cash-to", toId, setToId)}
            </div>
          ) : (
            <fieldset>
              <legend className={LABEL}>{t("sharedBy")}</legend>
              <div className="flex flex-wrap gap-2">
                {choices.map((person) => (
                  <label
                    key={person.id}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-border px-3.5 text-sm font-semibold has-checked:border-primary has-checked:bg-accent"
                  >
                    <input
                      type="checkbox"
                      checked={shared.has(person.id)}
                      onChange={(event) => {
                        const next = new Set(shared);
                        if (event.target.checked) next.add(person.id);
                        else next.delete(person.id);
                        setShared(next);
                      }}
                      className="accent-primary"
                    />
                    {nameOf(person.id)}
                  </label>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{t("equal")}</p>
            </fieldset>
          )}
          <div>
            <label htmlFor="cash-date" className={LABEL}>
              {t("date")}
            </label>
            <input id="cash-date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} className={FIELD} />
          </div>
          {!settlement && concertChoices.length > 0 && (
            <div>
              <label htmlFor="cash-concert" className={LABEL}>
                {t("concert")}
              </label>
              <select id="cash-concert" value={concertId} onChange={(event) => setConcertId(event.target.value)} className={FIELD}>
                <option value="">{t("noConcert")}</option>
                {concertChoices.map((concert) => (
                  <option key={concert.id} value={concert.id}>
                    {concert.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {settlement && <p className="text-xs text-muted-foreground">{t("settlementHint")}</p>}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] flex-1 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {saving ? t("saving") : t("save")}
            </button>
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-bold hover:bg-accent">
              {t("cancel")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
