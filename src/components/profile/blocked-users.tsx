"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { unblockUser } from "@/lib/actions/friends";

export interface BlockedUser {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

/** Reglages : les personnes bloquees, pour revenir dessus. */
export function BlockedUsers({ users }: { users: BlockedUser[] }) {
  const t = useTranslations("friends.blockedList");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const unblock = (id: string) => {
    setError(null);
    startTransition(async () => {
      const result = await unblockUser(id);
      if (result.success) router.refresh();
      else setError(result.error ?? null);
    });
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
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      {users.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="mt-6 divide-y divide-border border-y border-border">
          {users.map((user) => (
            <li key={user.id} className="flex items-center gap-3 py-3">
              {user.avatar_url ? (
                <img src={user.avatar_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
              ) : (
                <span className="h-10 w-10 shrink-0 rounded-full bg-muted" />
              )}
              <p className="min-w-0 flex-1 truncate">
                <span className="font-semibold">{user.display_name || user.username}</span>{" "}
                <span className="text-sm text-muted-foreground">@{user.username}</span>
              </p>
              <button
                type="button"
                disabled={pending}
                onClick={() => unblock(user.id)}
                className="min-h-[40px] shrink-0 rounded-full border border-border px-3.5 text-sm font-semibold transition-colors hover:bg-accent disabled:opacity-50"
              >
                {t("unblock")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
