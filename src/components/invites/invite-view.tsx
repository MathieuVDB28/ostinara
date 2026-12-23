"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Cover } from "@/components/ui/cover";
import { acceptInvite } from "@/lib/actions/invites";
import { withInvite, type Invite, type InviteStatus } from "@/lib/invites";
import { pricingHref } from "@/lib/usage-features";

const PRIMARY =
  "flex min-h-[52px] w-full items-center justify-center rounded-full bg-primary px-5 text-base font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50";
const SECONDARY =
  "flex min-h-[48px] w-full items-center justify-center rounded-full border border-border px-5 text-sm font-semibold transition-colors hover:bg-accent";

interface InviteViewProps {
  token: string;
  invite: Invite | null;
  signedIn: boolean;
}

/** La page d'un lien d'invitation : qui invite, ou, et un seul geste a faire. */
export function InviteView({ token, invite, signedIn }: InviteViewProps) {
  const t = useTranslations("invites.page");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<InviteStatus>(invite?.status ?? "invalid");
  const [failed, setFailed] = useState(false);

  const home = signedIn ? "/accueil" : "/";
  const inviter = invite?.inviter ? invite.inviter.display_name || invite.inviter.username : null;
  const band = invite?.band ?? null;

  if (!invite || status === "invalid") {
    return (
      <div className="w-full max-w-md space-y-5 text-center">
        <h1 className="font-display text-4xl font-extrabold uppercase leading-none">{t("invalidTitle")}</h1>
        <p className="text-muted-foreground">{t("invalidHint")}</p>
        <Link href={home} className={SECONDARY}>
          {t("home")}
        </Link>
      </div>
    );
  }

  const accept = () =>
    startTransition(async () => {
      setFailed(false);
      const result = await acceptInvite(token).catch(() => null);
      if (result?.success) router.replace(result.href);
      else if (result?.status) setStatus(result.status);
      else setFailed(true);
    });

  const title = band ? t("bandTitle", { band: band.name }) : t("friendTitle", { name: inviter ?? "" });
  const lead = band
    ? inviter
      ? t("bandLead", { name: inviter, count: band.members })
      : t("bandLeadNoName", { count: band.members })
    : t("friendLead");

  return (
    <div className="w-full max-w-md space-y-6 text-center">
      <div className="flex justify-center">
        {band ? (
          <Cover src={band.cover_url} className="h-24 w-24 rounded-xl" />
        ) : (
          <span className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-secondary font-display text-4xl font-bold text-muted-foreground">
            {invite.inviter?.avatar_url ? (
              <img src={invite.inviter.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              (inviter?.[0] ?? "?").toUpperCase()
            )}
          </span>
        )}
      </div>
      <div className="space-y-2">
        <h1 className="text-balance font-display text-4xl font-extrabold uppercase leading-none">{title}</h1>
        <p className="text-muted-foreground">{lead}</p>
      </div>

      {status !== "ok" ? (
        <div className="space-y-3">
          <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm">
            {t(`status.${status}`, { kind: invite.kind, name: inviter ?? "" })}
          </p>
          {status === "my_limit" ? (
            <Link href={pricingHref("friends")} className={PRIMARY}>
              {t("seePlans")}
            </Link>
          ) : status === "already" && band ? (
            <Link href={`/commu/groupes/${band.id}`} className={PRIMARY}>
              {t("openBand")}
            </Link>
          ) : null}
          <Link href={home} className={SECONDARY}>
            {t("home")}
          </Link>
        </div>
      ) : signedIn ? (
        <div className="space-y-3">
          <button type="button" disabled={pending} onClick={accept} className={PRIMARY}>
            {pending ? t("joining") : band ? t("join") : t("befriend")}
          </button>
          <Link href={home} className={SECONDARY}>
            {t("notNow")}
          </Link>
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              {t("failed")}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <Link href={withInvite("/register", token)} className={PRIMARY}>
            {t("register")}
          </Link>
          <Link href={withInvite("/login", token)} className={SECONDARY}>
            {t("login")}
          </Link>
          <p className="text-xs text-muted-foreground">{t("pitch")}</p>
        </div>
      )}
    </div>
  );
}
