"use client";

import { useState, useRef, useEffect } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/i18n/intl-locale";
import type { UseBandChatReturn } from "@/lib/hooks/use-band-chat";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/chat-messages";
import type { BandMessageWithProfile } from "@/types";
import { Icon } from "@/components/ui/icon";
import { BandChatNotifications } from "./band-chat-notifications";

interface BandChatPanelProps {
  /** Le fil, tenu par la page (useBandChat) : il reste a jour chat ferme. */
  chat: UseBandChatReturn;
  currentUserId: string;
  title?: string;
  /** Groupe en lecture seule : on lit le fil sans y ecrire. */
  readOnly?: boolean;
  /** Le reglage « Notifications du chat » de ce groupe, pour soi. */
  notifications?: { bandId: string; initialOn: boolean };
}

export function BandChatPanel({
  chat,
  currentUserId,
  title,
  readOnly = false,
  notifications,
}: BandChatPanelProps) {
  const { messages, isConnected, sendMessage } = chat;

  const t = useTranslations("rehearsals.chat");
  const tc = useTranslations("common");
  const intlLocale = useIntlLocale();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sending) return;

    setSending(true);
    setSendError(null);
    const error = await sendMessage(input);
    if (error === null) setInput("");
    else setSendError(error || t("sendFailed"));
    setSending(false);
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString(intlLocale, {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatDateSeparator = (dateString: string) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return tc("relative.todayCap");
    if (date.toDateString() === yesterday.toDateString()) return tc("relative.yesterdayCap");
    return date.toLocaleDateString(intlLocale, {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  };

  // Group messages by date
  const groupedMessages: { date: string; messages: BandMessageWithProfile[] }[] = [];
  let lastDate = "";
  for (const msg of messages) {
    const msgDate = new Date(msg.created_at).toDateString();
    if (msgDate !== lastDate) {
      groupedMessages.push({ date: msg.created_at, messages: [msg] });
      lastDate = msgDate;
    } else {
      groupedMessages[groupedMessages.length - 1].messages.push(msg);
    }
  }

  return (
    <div className="flex flex-col rounded-xl border border-border bg-card overflow-hidden h-full">
      {/* Header */}
      <div className="border-b border-border p-3 flex items-center justify-between">
        <h3 className="font-semibold">{title ?? t("title")}</h3>
        <div className="flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${
              isConnected ? "bg-success" : "bg-muted"
            }`}
          />
          <span className="text-xs text-muted-foreground">
            {isConnected ? t("connected") : t("disconnected")}
          </span>
        </div>
      </div>

      {notifications && !readOnly && (
        <BandChatNotifications bandId={notifications.bandId} initialOn={notifications.initialOn} />
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Icon name="chat_bubble_outline" className="h-8 w-8 mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {t("empty")}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {t("start")}
            </p>
          </div>
        ) : (
          groupedMessages.map((group, gi) => (
            <div key={gi}>
              {/* Date separator */}
              <div className="flex items-center gap-3 my-3">
                <div className="flex-1 border-t border-border" />
                <span className="text-xs text-muted-foreground">
                  {formatDateSeparator(group.date)}
                </span>
                <div className="flex-1 border-t border-border" />
              </div>

              {/* Messages for this date */}
              <div className="space-y-3">
                {group.messages.map((msg) => {
                  const isOwn = msg.user_id === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-2 ${isOwn ? "flex-row-reverse" : ""}`}
                    >
                      {/* Avatar */}
                      <div className="h-8 w-8 shrink-0 rounded-full bg-secondary flex items-center justify-center font-display text-xs font-extrabold text-muted-foreground overflow-hidden">
                        {msg.profile.avatar_url ? (
                          <img
                            src={msg.profile.avatar_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          (
                            msg.profile.display_name?.[0] ||
                            msg.profile.username[0]
                          ).toUpperCase()
                        )}
                      </div>

                      {/* Message */}
                      <div className={`max-w-[75%] ${isOwn ? "text-right" : ""}`}>
                        <div
                          className={`flex items-baseline gap-2 ${
                            isOwn ? "flex-row-reverse" : ""
                          }`}
                        >
                          <span className="text-xs font-medium">
                            {msg.profile.display_name || msg.profile.username}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatTime(msg.created_at)}
                          </span>
                        </div>
                        <p
                          className={`mt-1 rounded-xl px-3 py-1.5 font-serif text-[14px] italic leading-snug ${
                            isOwn
                              ? "bg-foreground text-background"
                              : "bg-secondary"
                          }`}
                        >
                          {msg.content}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      {!readOnly && (
      <form onSubmit={handleSubmit} className="border-t border-border p-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("placeholder")}
            maxLength={CHAT_MESSAGE_MAX_LENGTH}
            className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:border-primary"
            disabled={sending}
          />
          <button aria-label={t("send")}
            type="submit"
            disabled={!input.trim() || sending}
            className="rounded-xl bg-foreground px-4 py-2 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
              />
            </svg>
          </button>
        </div>
        {sendError && (
          <p role="status" className="mt-2 text-xs text-destructive">
            {sendError}
          </p>
        )}
      </form>
      )}
    </div>
  );
}
