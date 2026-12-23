"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link2, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import {
  deleteBandInviteLink,
  getBandInviteLink,
  getFriendInviteLink,
  renewBandInviteLink,
  renewFriendInviteLink,
} from "@/lib/actions/invites";
import type { InviteLink } from "@/lib/invites";

const PILL =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-semibold transition-colors hover:bg-accent disabled:opacity-50";

interface InviteLinkPanelProps {
  /** Un lien de groupe ; sans groupe, mon lien d'ami. */
  band?: { id: string; name: string };
}

/** Le lien a envoyer a qui n'a pas encore de compte, ou qu'on ne trouve pas. */
export function InviteLinkPanel({ band }: InviteLinkPanelProps) {
  const t = useTranslations("invites.panel");
  const tc = useTranslations("common");
  const locale = useIntlLocale();
  const [link, setLink] = useState<InviteLink | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bandId = band?.id;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await (bandId ? getBandInviteLink(bandId) : getFriendInviteLink()).catch(() => null);
      if (cancelled) return;
      if (result?.success) setLink(result.link);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [bandId]);

  const run = async (action: () => ReturnType<typeof renewFriendInviteLink>) => {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const result = await action();
      if (result.success) setLink(result.link);
      else setError(result.error);
    } catch {
      setError(tc("genericError"));
    } finally {
      setBusy(false);
    }
  };
  const renew = () => run(() => (bandId ? renewBandInviteLink(bandId) : renewFriendInviteLink()));

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError(t("copyFailed"));
    }
  };

  const share = async () => {
    if (!link) return;
    try {
      await navigator.share({ text: band ? t("shareBand", { band: band.name }) : t("shareFriend"), url: link.url });
    } catch {
      // Partage annule : rien a dire.
    }
  };

  if (!ready) return null;

  return (
    <section className="mt-5 border-t border-border pt-4">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <Link2 className="h-4 w-4" aria-hidden="true" />
        {band ? t("bandTitle") : t("friendTitle")}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">{band ? t("bandHint") : t("friendHint")}</p>

      {link ? (
        <>
          <input
            readOnly
            value={link.url}
            aria-label={t("url")}
            onFocus={(event) => event.target.select()}
            className="mt-3 min-h-[44px] w-full rounded-xl border border-input bg-background px-3 text-sm"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={copy} className={`${PILL} bg-primary text-primary-foreground hover:bg-primary hover:opacity-90`}>
              {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
            </button>
            {typeof navigator !== "undefined" && "share" in navigator && (
              <button type="button" onClick={share} className={PILL}>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                {t("share")}
              </button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {link.expiresAt &&
              `${t("expires", {
                date: new Date(link.expiresAt).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }),
              })} `}
            <button type="button" disabled={busy} onClick={renew} className="font-semibold text-foreground underline underline-offset-2 disabled:opacity-50">
              {t("renew")}
            </button>
            {bandId && (
              <>
                {" · "}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => deleteBandInviteLink(bandId))}
                  className="font-semibold text-foreground underline underline-offset-2 disabled:opacity-50"
                >
                  {t("disable")}
                </button>
              </>
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t("renewHint")}</p>
        </>
      ) : (
        <button type="button" disabled={busy} onClick={renew} className={`${PILL} mt-3`}>
          {busy ? t("creating") : t("create")}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
