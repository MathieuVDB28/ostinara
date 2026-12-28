"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { LocaleSwitcher } from "@/components/ui/locale-switcher";
import { LogoutButton } from "@/components/layout/logout-button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { FriendsPlayingSetting, NotificationSetting, PlannedMissedSetting,
  PlannedRemindersSetting,
  PracticeRemindersSetting,
  RehearsalsSetting, ShareSessionsSetting } from "./notification-setting";
import { SubscriptionStatusBadge } from "@/components/subscription";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import type { UserProfile } from "@/types";
import { Icon } from "@/components/ui/icon";
import { instrumentLabel, sortInstruments } from "@/lib/instruments";
import { useCanOfferInstall } from "@/lib/pwa-install";

interface SettingsListProps {
  profile: UserProfile;
}

interface SettingsRow {
  href: string;
  label: string;
  description: string;
  icon: string;
  value?: string;
}

function Row({ row }: { row: SettingsRow }) {
  return (
    <Link
      href={row.href}
      className="flex min-h-[56px] items-center gap-4 py-3 transition-colors hover:bg-accent/50"
    >
      <Icon name={row.icon} className="h-[22px] w-[22px] shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{row.label}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {row.description}
        </span>
      </span>
      {row.value && (
        <span className="shrink-0 text-xs font-medium text-muted-foreground">
          {row.value}
        </span>
      )}
      <Icon name="chevron_right" className="h-[20px] w-[20px] shrink-0 text-muted-foreground" />
    </Link>
  );
}

/**
 * Reglages en liste, pas en onglets : c'est le troisieme niveau de
 * navigation, et une quatrieme barre d'onglets ici rendrait l'app
 * illisible. Chaque ligne pousse une vue de detail.
 */
export function SettingsList({ profile }: SettingsListProps) {
  const t = useTranslations("profile.settings");
  const te = useTranslations("enums");
  const tx = useTranslations("profile.export");
  const td = useTranslations("offline.device");
  const instruments = sortInstruments(profile.instruments ?? []);
  // Le tuto d'installation, pour qui a refuse l'encart de l'Accueil.
  // Cache dans l'app installee (on ne le sait qu'une fois monte).
  const canOfferInstall = useCanOfferInstall();

  const account: SettingsRow[] = [
    {
      href: "/profile/edit",
      label: t("profile"),
      description: t("profileHint"),
      icon: "person",
    },
    {
      href: "/profil/reglages/instruments",
      label: t("instruments"),
      description: instruments.length
        ? instruments.map((entry) => instrumentLabel(entry, te)).join(" · ")
        : t("instrumentsEmpty"),
      icon: "music_note",
    },
    {
      href: "/profile/edit?tab=privacy",
      label: t("privacy"),
      description: profile.is_private
        ? t("private")
        : t("friendsOnly"),
      icon: "lock",
    },
    {
      href: "/profil/reglages/bloques",
      label: t("blocked"),
      description: t("blockedHint"),
      icon: "group",
    },
    // L'equipe editoriale : on y postule, ou l'on y est deja
    {
      href: "/profil/reglages/equipe",
      label: t("staff"),
      description: profile.staff_role
        ? t(profile.staff_role === "admin" ? "staffAdmin" : "staffEditor")
        : t("staffHint"),
      icon: "edit",
    },
    ...(profile.staff_role === "admin"
      ? [{ href: "/admin", label: t("admin"), description: t("adminHint"), icon: "group" }]
      : []),
  ];

  return (
    <div className="max-w-2xl space-y-7">
      {/* Abonnement */}
      <section>
        <h2 className="mb-1 border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {t("subscription")}
        </h2>
        <div className="py-3">
          <div className="mb-3">
            <SubscriptionStatusBadge
              plan={profile.plan}
              status={profile.subscription_status}
              periodEnd={profile.subscription_period_end}
            />
          </div>
          <Link
            href="/account/subscription"
            className="flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            {profile.plan === "free" ? t("upgrade") : t("manage")}
          </Link>
        </div>
      </section>

      {/* Compte */}
      <section>
        <h2 className="mb-1 border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {t("account")}
        </h2>
        <div className="divide-y divide-border border-b border-border">
          {account.map((row) => (
            <Row key={row.href} row={row} />
          ))}
        </div>
      </section>

      {/* Notifications : le bouton flottait sur toutes les pages, il vit ici */}
      <section>
        <h2 className="mb-1 border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {t("notifications")}
        </h2>
        <div className="divide-y divide-border border-b border-border">
          <NotificationSetting />
          <PracticeRemindersSetting initialOn={profile.practice_reminders !== false} />
          <PlannedRemindersSetting initialOn={profile.notify_planned !== false} />
          <PlannedMissedSetting initialOn={profile.notify_planned_missed !== false} />
          <RehearsalsSetting initialOn={profile.notify_rehearsals !== false} />
          <ShareSessionsSetting initialOn={profile.share_sessions !== false} />
          <FriendsPlayingSetting initialOn={profile.notify_friends_playing !== false} />
        </div>
      </section>

      {/* Application : ce qui marche sans reseau, et l'installer */}
      <section>
          <h2 className="mb-1 border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {t("app")}
          </h2>
          <div className="divide-y divide-border border-b border-border">
            <Row
              row={{
                href: "/profil/reglages/appareil",
                label: td("title"),
                description: td("settingsHint"),
                icon: "cloud_off",
              }}
            />
            {canOfferInstall && (
              <Row
                row={{
                  href: "/installer",
                  label: t("installApp"),
                  description: t("installAppHint"),
                  icon: "download",
                }}
              />
            )}
          </div>
        </section>

      {/* Apparence : le bouton de theme n'existait que dans la sidebar desktop */}
      <section>
        <h2 className="mb-1 border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {t("appearance")}
        </h2>
        <div className="py-3">
          <ThemeToggle />
        </div>
      </section>

      {/* Langue : choisie a l'inscription d'apres le pays, modifiable ici */}
      <section>
        <h2 className="mb-1 border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {t("language")}
        </h2>
        <div className="space-y-2 py-3">
          <LocaleSwitcher variant="full" />
          <p className="text-xs text-muted-foreground">{t("languageHint")}</p>
        </div>
      </section>

      {/* Mes donnees : l'export (Pro) */}
      <section>
        <h2 className="mb-1 border-b border-border pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {tx("title")}
        </h2>
        <div className="space-y-2 py-3">
          <p className="text-sm text-muted-foreground">{tx("hint")}</p>
          {profile.plan === "free" ? (
            <ProUpsell source="export" compact feature={tx("upsell")} description="" />
          ) : (
            <a
              href="/api/export"
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-accent"
            >
              <Icon name="download" className="h-4 w-4" />
              {tx("download")}
            </a>
          )}
        </div>
      </section>

      {/* Session */}
      <section>
        <LogoutButton
          label={t("logout")}
          className="min-h-[44px] w-full rounded-xl border border-border px-4 py-3 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-60"
        />
      </section>

      <Link
        href="/profil/reglages/supprimer"
        className="block py-2 text-center text-sm text-muted-foreground underline underline-offset-2 hover:text-destructive"
      >
        {t("deleteAccount")}
      </Link>

      <p className="px-1 pb-2 text-center text-xs text-muted-foreground">
        {t("loggedAs", { username: profile.username ?? "" })}
      </p>
    </div>
  );
}
