"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createPracticeSession } from "@/lib/actions/practice";
import {
  MAX_SYNC_ATTEMPTS,
  enqueueSession,
  markQueueFailure,
  readQueue,
  readSnapshot,
  removeFromQueue,
  resetQueueAttempts,
  writeSnapshot,
} from "@/lib/offline/db";
import { getReadableRecordingIds } from "@/lib/actions/prepare";
import { cleanRecordings, listRecordings } from "@/lib/offline/recordings";
import { applyOfflineChange } from "@/lib/actions/offline-changes";
import type { QueuedChange } from "@/lib/offline/changes";
import { putChange, readChanges, removeChange } from "@/lib/offline/changes-db";
import { hasSheets } from "@/lib/offline/song-sheets";
import { warmPdfWorker } from "@/lib/pdf";
import type {
  CreatePracticeSessionInput,
  OfflineSnapshot,
  QueuedPracticeSession,
} from "@/types";
import { Icon } from "@/components/ui/icon";
import { ChangesDialog } from "./changes-dialog";

/**
 * Le hors-ligne, pour de vrai.
 *
 * L'app etait installable et se declarait PWA, mais chaque ecran passait
 * par un Server Component : dans une salle de repet' au sous-sol, ouvrir
 * l'app installee donnait une page blanche. C'est exactement la situation
 * ou on en a besoin.
 *
 * Trois responsabilites, et rien d'autre :
 *   1. garder une copie a jour de la bibliotheque et du journal ;
 *   2. accepter une session enregistree sans reseau, et la garder ;
 *   3. l'envoyer des que le reseau revient, sans rien demander.
 */

/** Revenir dans l'onglet ne retelecharge pas une copie de moins d'une minute. */
const SNAPSHOT_FRESH_MS = 60_000;

interface OfflineValue {
  /** Le compte connecte ; `null` hors du provider. */
  userId: string | null;
  /** `navigator.onLine`, corrige par les evenements. */
  isOnline: boolean;
  /** L'instantane local, `null` tant qu'il n'a jamais ete constitue. */
  snapshot: OfflineSnapshot | null;
  queue: QueuedPracticeSession[];
  /** Les modifications faites sans reseau, pas encore envoyees. */
  changes: QueuedChange[];
  /** Garder la sienne (elle repart), ou s'en tenir a ce qui est en ligne. */
  resolveChange: (entry: QueuedChange, keep: "mine" | "theirs") => Promise<void>;
  /** Une synchronisation est en cours. */
  isSyncing: boolean;
  /**
   * Enregistre une session : directement si le reseau est la, en file
   * sinon. Rend `queued` pour que l'appelant sache quoi dire.
   */
  saveSession: (
    input: CreatePracticeSessionInput
  ) => Promise<{ success: boolean; queued: boolean; error?: string; sessionKey?: string }>;
  /** Force l'envoi de la file. `force` relance aussi les envois abandonnes. */
  sync: (force?: boolean) => Promise<void>;
  /** Force le rafraichissement de l'instantane ; faux s'il a echoue. */
  refreshSnapshot: () => Promise<boolean>;
}

const OfflineContext = createContext<OfflineValue | null>(null);

/**
 * Hors du provider, on rend un objet inerte plutot que de lever.
 *
 * Les modales de session sont montees dans des arbres varies (layout
 * principal, page de repli hors ligne) : les obliger toutes a vivre sous
 * le provider ferait echouer un ecran pour une commodite.
 */
export function useOffline(): OfflineValue {
  const context = useContext(OfflineContext);
  if (context) return context;

  return {
    userId: null,
    isOnline: true,
    snapshot: null,
    queue: [],
    changes: [],
    resolveChange: async () => {},
    isSyncing: false,
    saveSession: async (input) => {
      const result = await createPracticeSession(input);
      return {
        success: result.success,
        queued: false,
        error: result.error,
        sessionKey: result.sessionKey,
      };
    },
    sync: async () => {},
    refreshSnapshot: async () => false,
  };
}

/**
 * La version hors ligne : une session jouee la attend toujours sur l'appareil.
 * Elle part quand l'app complete se rouvre, meme si le reseau revient entre-temps.
 */
export function DeviceSessionProvider({
  userId,
  onQueued,
  children,
}: {
  userId: string;
  onQueued: (queue: QueuedPracticeSession[]) => void;
  children: ReactNode;
}) {
  const value = useMemo<OfflineValue>(
    () => ({
      userId,
      isOnline: false,
      snapshot: null,
      queue: [],
      changes: [],
      resolveChange: async () => {},
      isSyncing: false,
      saveSession: async (input) => {
        const entry = await enqueueSession(input, userId);
        const queue = await readQueue(userId);
        // Le stockage peut refuser en silence : ne pas dire « gardee » a tort.
        if (!queue.some((one) => one.localId === entry.localId)) return { success: false, queued: false };
        onQueued(queue);
        return { success: true, queued: true };
      },
      sync: async () => {},
      refreshSnapshot: async () => false,
    }),
    [userId, onQueued]
  );
  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function OfflineProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const router = useRouter();
  const tb = useTranslations("offline.banner");

  // Le rendu serveur ne connait pas l'etat du reseau : on part de
  // « en ligne » et on corrige au montage. L'inverse afficherait le
  // bandeau une fraction de seconde a chaque chargement.
  const [isOnline, setIsOnline] = useState(true);
  const [snapshot, setSnapshot] = useState<OfflineSnapshot | null>(null);
  const [queue, setQueue] = useState<QueuedPracticeSession[]>([]);
  const [changes, setChanges] = useState<QueuedChange[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Deux evenements « online » rapproches ne doivent pas lancer deux
  // vidages concurrents. Le second attend le premier.
  const syncingRef = useRef<Promise<void> | null>(null);

  const refreshedAtRef = useRef(0);

  const refreshSnapshot = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch("/api/offline/snapshot", {
        cache: "no-store",
      });
      if (!response.ok) return false;
      const fresh = (await response.json()) as OfflineSnapshot;
      await writeSnapshot(fresh);
      setSnapshot(fresh);
      refreshedAtRef.current = Date.now();
      return true;
    } catch {
      // Hors ligne : l'instantane precedent reste valable, c'est tout
      // l'interet d'en avoir un.
      return false;
    }
  }, []);

  /**
   * Vide la file.
   *
   * `force` relance aussi les sessions qui ont epuise leurs tentatives :
   * c'est ce que fait le bouton « Réessayer » du bandeau. Sans lui, ce
   * bouton n'aurait aucun effet sur les seules sessions dont on se
   * preoccupe encore.
   */
  const flushQueue = useCallback(async (force: boolean) => {
    if (force) await resetQueueAttempts(userId);

    const pending = await readQueue(userId);
    const sendable = pending.filter(
      (entry) => force || entry.attempts < MAX_SYNC_ATTEMPTS
    );
    if (sendable.length === 0) {
      setQueue(pending);
      return;
    }

    setIsSyncing(true);

    let sent = 0;

    // En serie, pas en parallele : l'ordre des sessions est celui dans
    // lequel elles ont ete jouees, et chaque insertion declenche le
    // recalcul de la progression du morceau.
    for (const entry of sendable) {
      try {
        const result = await createPracticeSession({ ...entry.input, client_id: entry.localId });
        if (result.success) {
          await removeFromQueue(entry.localId);
          sent += 1;
        } else {
          await markQueueFailure(entry, result.error ?? tb("failed"));
        }
      } catch (error) {
        await markQueueFailure(
          entry,
          error instanceof Error ? error.message : tb("network")
        );
        // Le reseau est reparti : inutile d'insister sur les suivantes.
        break;
      }
    }

    setQueue(await readQueue(userId));
    setIsSyncing(false);

    if (sent > 0) {
      await refreshSnapshot();
      router.refresh();
    }
  }, [refreshSnapshot, router, tb, userId]);

  /** Envoie les modifications, dans l'ordre ou elles ont ete faites. */
  const flushChanges = useCallback(async (force: boolean) => {
    const sendable = (await readChanges(userId)).filter(
      (entry) => entry.theirs === undefined && (force || entry.attempts < MAX_SYNC_ATTEMPTS)
    );
    if (sendable.length === 0) {
      setChanges(await readChanges(userId));
      return;
    }
    setIsSyncing(true);
    let sent = 0;
    for (const entry of sendable) {
      try {
        const tried = { ...entry, sent: true };
        await putChange(tried);
        const result = await applyOfflineChange(entry.change);
        if (result.status === "done") {
          await removeChange(entry);
          sent += 1;
        } else if (result.status === "conflict") {
          await putChange({ ...tried, theirs: result.theirs });
        } else {
          await putChange({ ...tried, error: result.error, attempts: result.final ? MAX_SYNC_ATTEMPTS : entry.attempts + 1 });
        }
      } catch {
        // Le reseau est reparti : la suite attendra, sans compter d'echec.
        break;
      }
    }
    setChanges(await readChanges(userId));
    setIsSyncing(false);
    if (sent > 0) {
      await refreshSnapshot();
      router.refresh();
    }
  }, [refreshSnapshot, router, userId]);

  const sync = useCallback((force = false): Promise<void> => {
    // Les sessions d'abord : un morceau declare maitrise l'est apres le tempo joue.
    syncingRef.current ??= flushQueue(force)
      .then(() => flushChanges(force))
      .finally(() => {
        syncingRef.current = null;
      });
    return syncingRef.current;
  }, [flushQueue, flushChanges]);

  const resolveChange = useCallback<OfflineValue["resolveChange"]>(
    async (entry, keep) => {
      if (keep === "theirs") await removeChange(entry).catch(() => undefined);
      else {
        const { theirs, change } = entry;
        // On a vu l'autre version : elle devient l'origine, et la notre la remplace.
        const next = theirs !== undefined && "base" in change ? { ...change, base: theirs } : change;
        await putChange({ ...entry, change: next, theirs: undefined, error: undefined, attempts: 0 }).catch(() => undefined);
      }
      setChanges(await readChanges(userId));
      if (keep === "mine") await sync();
    },
    [sync, userId]
  );

  const saveSession = useCallback<OfflineValue["saveSession"]>(
    async (input) => {
      // Tire avant le premier envoi : si sa reponse se perd, le renvoi le reprend.
      const tagged = { ...input, client_id: crypto.randomUUID() };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueSession(tagged, userId);
        setQueue(await readQueue(userId));
        return { success: true, queued: true };
      }

      try {
        const result = await createPracticeSession(tagged);
        if (result.success) return { success: true, queued: false, sessionKey: result.sessionKey };
        return { success: false, queued: false, error: result.error };
      } catch {
        /*
         * Le reseau a lache pendant l'envoi. `navigator.onLine` disait
         * « en ligne » — il ment souvent, notamment sur un wifi capte
         * mais sans route. On met en file plutot que de perdre la
         * session : c'est le seul cas ou l'app a vraiment quelque chose
         * a perdre.
         */
        await enqueueSession(tagged, userId);
        setQueue(await readQueue(userId));
        return { success: true, queued: true };
      }
    },
    [userId]
  );

  // Etat initial : ce qu'on a en local, puis ce que le serveur en dit.
  useEffect(() => {
    let cancelled = false;

    setIsOnline(navigator.onLine);

    void (async () => {
      const [stored, pending] = await Promise.all([readSnapshot(), readQueue(userId)]);
      if (cancelled) return;
      if (stored?.userId === userId) setSnapshot(stored);
      setQueue(pending);
      setChanges(await readChanges(userId));

      if (navigator.onLine) {
        await refreshSnapshot();
        await sync();
      }
    })();

    return () => {
      cancelled = true;
    };
    // Au montage uniquement : `sync` et `refreshSnapshot` sont stables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Le menage des enregistrements : perimes, supprimes, ou d'un groupe quitte.
  useEffect(() => {
    void (async () => {
      await cleanRecordings(userId);
      const ids = (await listRecordings(userId)).map((one) => one.id);
      if (ids.length === 0 || !navigator.onLine) return;
      const readable = await getReadableRecordingIds(ids).catch(() => null);
      if (readable) await cleanRecordings(userId, new Set(readable));
    })();
  }, [userId]);

  // Les partitions vivent deja ici : il ne manque que le moteur qui les affiche.
  useEffect(() => {
    void hasSheets(userId).then((has) => (has ? warmPdfWorker() : undefined));
  }, [userId]);

  // Le retour du reseau vide la file, sans rien demander.
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void sync();
      void refreshSnapshot();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [sync, refreshSnapshot]);

  /*
   * L'instantane se rafraichit aussi au retour dans l'onglet.
   *
   * Descendre au sous-sol, c'est souvent ouvrir l'app juste avant : la
   * copie doit dater de quelques secondes, pas du dernier chargement
   * complet de la page.
   */
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && navigator.onLine && Date.now() - refreshedAtRef.current > SNAPSHOT_FRESH_MS) {
        void refreshSnapshot();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, [refreshSnapshot]);

  const value = useMemo<OfflineValue>(
    () => ({
      userId,
      isOnline,
      snapshot,
      queue,
      changes,
      resolveChange,
      isSyncing,
      saveSession,
      sync,
      refreshSnapshot,
    }),
    [userId, isOnline, snapshot, queue, changes, resolveChange, isSyncing, saveSession, sync, refreshSnapshot]
  );

  return (
    <OfflineContext.Provider value={value}>
      {children}
      <OfflineBanner />
    </OfflineContext.Provider>
  );
}

/**
 * Le bandeau.
 *
 * Il ne s'affiche que quand il dit quelque chose : hors ligne, ou en
 * ligne avec des sessions encore en attente. Un indicateur permanent
 * « connecte » serait du bruit.
 */
function OfflineBanner() {
  const { isOnline, queue, changes, isSyncing, sync } = useOffline();
  const [checking, setChecking] = useState(false);
  const t = useTranslations("offline.banner");

  // Un choix a faire, ou un refus a lire : cela ne partira pas tout seul.
  const toCheck = changes.filter((entry) => entry.theirs !== undefined || entry.attempts >= MAX_SYNC_ATTEMPTS);
  const pending = [
    ...queue.filter((entry) => entry.attempts < MAX_SYNC_ATTEMPTS),
    ...changes.filter((entry) => !toCheck.includes(entry)),
  ];
  const stuck = queue.filter((entry) => entry.attempts >= MAX_SYNC_ATTEMPTS);

  if (isOnline && pending.length === 0 && stuck.length === 0 && toCheck.length === 0) return null;

  const label = !isOnline
    ? pending.length > 0
      ? t("offlinePending", { count: pending.length })
      : t("offlineCached")
    : stuck.length > 0
      ? t("stuck", { count: stuck.length })
      : isSyncing
        ? t("syncing")
        : toCheck.length > 0
          ? t("toCheck", { count: toCheck.length })
        : t("toSend", { count: pending.length });

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:bottom-4 lg:left-64"
    >
      <p
        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm shadow-md ${
          stuck.length > 0
            ? "border-destructive/30 bg-destructive/10 text-destructive"
            : "border-border bg-card text-muted-foreground"
        }`}
      >
        <Icon
          name={isSyncing ? "progress_activity" : isOnline ? "cloud_upload" : "cloud_off"}
          className={`h-[18px] w-[18px] ${isSyncing ? "animate-spin" : ""}`}
        />
        <span>{label}</span>

        {!isOnline && (
          // Un vrai chargement : le service worker garde cette page.
          <a href="/offline" className="ml-1 rounded-lg px-2 py-1 text-xs font-semibold text-foreground underline-offset-2 hover:underline">
            {t("open")}
          </a>
        )}

        {isOnline && !isSyncing && toCheck.length > 0 && (
          <button
            type="button"
            onClick={() => setChecking(true)}
            className="ml-1 rounded-lg px-2 py-1 text-xs font-semibold text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("check")}
          </button>
        )}

        {isOnline && !isSyncing && (pending.length > 0 || stuck.length > 0) && (
          <button
            type="button"
            onClick={() => void sync(true)}
            className="ml-1 rounded-lg px-2 py-1 text-xs font-semibold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("retry")}
          </button>
        )}
      </p>
      {checking && toCheck.length > 0 && <ChangesDialog entries={toCheck} onClose={() => setChecking(false)} />}
    </div>
  );
}
