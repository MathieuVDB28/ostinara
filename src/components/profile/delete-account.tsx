"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { deleteMyAccount, type OwnedBandToHandOver } from "@/lib/actions/account";
import { purgeOfflineData } from "@/lib/offline/purge";
import { purgePracticeFiles } from "@/lib/offline/practice-files";
import { purgeSheets } from "@/lib/offline/song-sheets";

interface Props {
  username: string;
  bands: OwnedBandToHandOver[];
  soloBands: string[];
  hasPosts: boolean;
}

/** Supprimer son compte : ce qui part, ce qui reste, qui reprend les groupes. */
export function DeleteAccount({ username, bands, soloBands, hasPosts }: Props) {
  const t = useTranslations("profile.deleteAccount");
  const [transfers, setTransfers] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = typed.trim() === username && bands.every((band) => transfers[band.id]) && !hasPosts;

  const handleDelete = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await deleteMyAccount({ username: typed, transfers });
      if (!result.success) {
        setError(result.error ?? t("failed"));
        setPending(false);
        return;
      }
    } catch {
      setError(t("failed"));
      setPending(false);
      return;
    }
    // La copie hors ligne part aussi ; un vrai chargement vide l'app en memoire.
    await Promise.all([purgeOfflineData(), purgePracticeFiles(), purgeSheets()]).catch(console.error);
    window.location.href = "/";
  };

  return (
    <div className="max-w-2xl">
      <Link
        href="/profil/reglages"
        className="-ml-1 mb-2 inline-flex min-h-[36px] items-center gap-1 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
        {t("back")}
      </Link>
      <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">{t("title")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{t("lead")}</p>

      <ul className="mt-6 divide-y divide-border border-y border-border text-sm">
        <li className="py-3">{t("gone")}</li>
        <li className="py-3">{t("subscription")}</li>
        <li className="py-3">{t("bandContent")}</li>
        <li className="py-3">{t("forum")}</li>
        {soloBands.length > 0 && (
          <li className="py-3">{t("soloBands", { count: soloBands.length, names: soloBands.join(", ") })}</li>
        )}
      </ul>

      {hasPosts ? (
        <p role="alert" className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {t("hasPosts")}
        </p>
      ) : (
        <form onSubmit={handleDelete} className="mt-8 space-y-6">
          {bands.length > 0 && (
            <fieldset className="space-y-4">
              <legend className="font-display text-2xl font-extrabold uppercase leading-none">{t("handOver")}</legend>
              <p className="text-sm text-muted-foreground">{t("handOverHint")}</p>
              {bands.map((band) => {
                const heir = band.members.find((member) => member.id === transfers[band.id]);
                return (
                  <div key={band.id} className="space-y-1.5">
                    <label htmlFor={`band-${band.id}`} className="text-sm font-semibold">
                      {band.name}
                    </label>
                    <select
                      id={`band-${band.id}`}
                      required
                      value={transfers[band.id] ?? ""}
                      onChange={(event) => setTransfers((all) => ({ ...all, [band.id]: event.target.value }))}
                      className="min-h-[44px] w-full rounded-xl border border-input bg-background px-4 text-base"
                    >
                      <option value="">{t("choose")}</option>
                      {band.members.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name}
                        </option>
                      ))}
                    </select>
                    {heir && !heir.hasBandPlan && (
                      <p className="text-xs text-muted-foreground">{t("grace", { name: heir.name })}</p>
                    )}
                  </div>
                );
              })}
            </fieldset>
          )}

          <div className="space-y-1.5">
            <label htmlFor="confirm-username" className="text-sm font-semibold">
              {t("confirm", { username })}
            </label>
            <input
              id="confirm-username"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-h-[44px] w-full rounded-xl border border-input bg-background px-4 text-base"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={!ready || pending}
            className="min-h-[48px] w-full rounded-xl border border-destructive px-4 text-sm font-bold text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
          >
            {pending ? t("deleting") : t("submit")}
          </button>
        </form>
      )}
    </div>
  );
}
