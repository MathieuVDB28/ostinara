"use client";

import { useState, useTransition } from "react";
import { Bell, BellOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Switch } from "@/components/profile/notification-setting";
import { setBandChatNotifications } from "@/lib/actions/bands";

/**
 * Le reglage, pour soi, des notifications du chat d'un groupe (general et
 * fils des repetes) : ecrit tout de suite, revient en arriere si
 * l'enregistrement echoue.
 */
export function BandChatNotifications({ bandId, initialOn }: { bandId: string; initialOn: boolean }) {
  const t = useTranslations("rehearsals.chat");
  const [on, setOn] = useState(initialOn);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const next = !on;
    setOn(next);
    setError(null);
    startTransition(async () => {
      const result = await setBandChatNotifications(bandId, next);
      if (!result.success) {
        setOn(!next);
        setError(t("notifsFailed"));
      }
    });
  };

  const Icon = on ? Bell : BellOff;

  return (
    <div className="border-b border-border px-3 py-2">
      <div className="flex min-h-[44px] items-center gap-3">
        <Icon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span id={`band-chat-notifs-${bandId}`} className="block text-sm font-medium">
            {t("notifs")}
          </span>
          <span className="block text-xs text-muted-foreground">{on ? t("notifsOn") : t("notifsOff")}</span>
        </span>
        <Switch on={on} labelledBy={`band-chat-notifs-${bandId}`} disabled={pending} onClick={toggle} />
      </div>
      {error && (
        <p role="status" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
