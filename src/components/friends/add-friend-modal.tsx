"use client";

import Image from "next/image";
import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { searchUsers, sendFriendRequest } from "@/lib/actions/friends";
import { InviteLinkPanel } from "@/components/invites/invite-link-panel";
import type { UserSearchResult } from "@/types";
import { announcePlanLimit } from "@/components/subscription/plan-limit-notice";

interface AddFriendModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AddFriendModal({ isOpen, onClose, onSuccess }: AddFriendModalProps) {
  const t = useTranslations("friends.add");
  const tc = useTranslations("common");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Debounced search. Champ vide : rien a montrer, sans effacer les
  // resultats dans l'effet (cf. `shownResults`).
  useEffect(() => {
    if (!query.trim()) return;

    const timer = setTimeout(async () => {
      setLoading(true);
      const users = await searchUsers(query);
      setResults(users);
      setLoading(false);
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const shownResults = query.trim() ? results : [];

  const handleSendRequest = async (userId: string, username: string) => {
    setSending(userId);
    setError(null);
    setSuccessMessage(null);

    const result = await sendFriendRequest(userId);

    if (result.success) {
      setSuccessMessage(t("sent", { username }));
      // Update local state
      setResults((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, friendshipStatus: "pending" as const } : u
        )
      );
      onSuccess();
    } else {
      setError(result.error || tc("genericError"));
      announcePlanLimit(result);
    }

    setSending(null);
  };

  const handleClose = useCallback(() => {
    setQuery("");
    setResults([]);
    setError(null);
    setSuccessMessage(null);
    onClose();
  }, [onClose]);

  // Escape key and body scroll lock
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", handleEsc);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleEsc);
      document.body.style.overflow = "";
    };
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const getStatusLabel = (status: UserSearchResult["friendshipStatus"]) => {
    switch (status) {
      case "self":
        return { text: t("self"), disabled: true };
      case "accepted":
        return { text: t("friend"), disabled: true };
      case "pending":
        return { text: t("pending"), disabled: true };
      case "blocked":
        return { text: t("blocked"), disabled: true };
      default:
        return { text: t("add"), disabled: false };
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-background/80 backdrop-blur-sm"
        onClick={handleClose}
      />

      {/* Modal */}
      <div className="relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-md">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="font-display text-3xl font-extrabold uppercase leading-none">{t("title")}</h2>
          <button aria-label={tc("close")}
            onClick={handleClose}
            className="rounded-lg p-2 text-muted-foreground hover:bg-accent"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Search input */}
        <div className="relative mb-4">
          <svg
            className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("placeholder")}
            className="w-full rounded-lg border border-input bg-background py-3 pl-10 pr-4 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            autoFocus
          />
          {loading && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          )}
        </div>

        {/* Messages */}
        {error && (
          <div className="mb-4 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}
        {successMessage && (
          <div className="mb-4 rounded-lg bg-success/10 px-4 py-3 text-sm text-success">
            {successMessage}
          </div>
        )}

        {/* Results */}
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {shownResults.map((user) => {
            const status = getStatusLabel(user.friendshipStatus);
            return (
              <div
                key={user.id}
                className="flex items-center gap-3 rounded-lg p-3 hover:bg-accent"
              >
                {/* Avatar */}
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary font-semibold text-muted-foreground">
                  {user.avatar_url ? (
                    <Image
                      src={user.avatar_url}
                      alt={user.username}
                      className="h-10 w-10 rounded-full object-cover"
                      width={40}
                      height={40}
                    />
                  ) : (
                    user.display_name?.[0]?.toUpperCase() || user.username[0].toUpperCase()
                  )}
                </div>

                {/* Info */}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {user.display_name || user.username}
                  </div>
                  <div className="truncate text-sm text-muted-foreground">
                    @{user.username}
                  </div>
                </div>

                {/* Action button */}
                <button
                  onClick={() => handleSendRequest(user.id, user.username)}
                  disabled={status.disabled || sending === user.id}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    status.disabled
                      ? "bg-muted text-muted-foreground"
                      : "bg-primary text-primary-foreground hover:opacity-90"
                  } disabled:opacity-50`}
                >
                  {sending === user.id ? "..." : status.text}
                </button>
              </div>
            );
          })}

          {query && !loading && shownResults.length === 0 && (
            <div className="py-8 text-center text-muted-foreground">
              {t("none")}
            </div>
          )}

          {!query && (
            <div className="py-8 text-center text-muted-foreground">
              {t("hint")}
            </div>
          )}
        </div>

        <InviteLinkPanel />
      </div>
    </div>
  );
}
