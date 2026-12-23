"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { blockUser } from "@/lib/actions/friends";

/** Bloquer quelqu'un, en bas de son profil. Demande confirmation : l'amitie part. */
export function BlockUser({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations("friends.block");
  const tc = useTranslations("common");
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const block = () => {
    setError(null);
    startTransition(async () => {
      const result = await blockUser(userId);
      if (!result.success) {
        setError(result.error ?? tc("genericError"));
        return;
      }
      setConfirming(false);
      router.refresh();
    });
  };

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-muted-foreground hover:text-destructive"
      >
        <Ban className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        {t("action", { name })}
      </button>
    );
  }

  return (
    <div className="max-w-md space-y-3 border-y border-border py-4">
      <p className="font-semibold">{t("title", { name })}</p>
      <p className="text-sm text-muted-foreground">{t("explain")}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={block}
          disabled={pending}
          className="min-h-[44px] rounded-xl border border-destructive px-4 text-sm font-bold text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
        >
          {t("confirm")}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-semibold transition-colors hover:bg-accent"
        >
          {tc("cancel")}
        </button>
      </div>
    </div>
  );
}
