"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { logout } from "@/lib/actions/auth";
import { readQueue } from "@/lib/offline/db";
import { readChanges } from "@/lib/offline/changes-db";
import { purgeOfflineData } from "@/lib/offline/purge";
import { useOffline } from "@/components/offline/offline-provider";

/** Au-dela, le reseau ne repond pas : on demande plutot que d'attendre. */
const SYNC_TIMEOUT_MS = 10_000;

/**
 * La deconnexion, cache local compris.
 *
 * C'etait un `<form action={logout}>`. Depuis que l'app garde une copie
 * hors ligne de la bibliotheque et du journal, ca ne suffit plus : sur un
 * telephone partage, couper le reseau apres la deconnexion aurait ramene
 * les donnees du compte precedent.
 *
 * Le menage precede l'appel au serveur et non l'inverse : `logout()`
 * redirige, et une navigation en cours annule les taches asynchrones qui
 * n'ont pas eu le temps de se terminer.
 *
 * Les sessions et modifications faites sans reseau partent d'abord. S'il en reste, on
 * previent : le menage les effacerait. Sans reseau, on ne se deconnecte pas,
 * le serveur ne pourrait pas fermer la session.
 */
export function LogoutButton({
  label,
  className,
}: {
  label: string;
  className: string;
}) {
  const t = useTranslations("nav");
  const { userId, sync } = useOffline();
  const [pending, setPending] = useState(false);

  const handleClick = async () => {
    if (!navigator.onLine) {
      window.alert(t("logoutOffline"));
      return;
    }
    setPending(true);
    const owner = userId ?? undefined;
    const unsent = async () => (await readQueue(owner)).length + (owner ? (await readChanges(owner)).length : 0);
    if ((await unsent()) > 0) {
      await Promise.race([
        sync(true).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, SYNC_TIMEOUT_MS)),
      ]);
      const left = await unsent();
      if (left > 0 && !window.confirm(t("logoutUnsent", { count: left }))) {
        setPending(false);
        return;
      }
    }
    await purgeOfflineData(owner);
    await logout();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      className={className}
    >
      {pending ? t("loggingOut") : label}
    </button>
  );
}
