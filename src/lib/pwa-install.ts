"use client";

import { useSyncExternalStore } from "react";

/**
 * Installation de l'app (PWA) : ce que le navigateur en dit.
 *
 * Partage par la page /installer, l'encart de l'Accueil et la ligne des
 * Reglages. Chrome (Android, ordinateur) envoie `beforeinstallprompt` une
 * fois, souvent avant que le composant qui en a besoin soit monte : on
 * l'ecoute des le chargement du module et on le garde.
 */

export type InstallPlatform = "ios" | "android";

/** Evenement non standard de Chrome / Android, absent des types du DOM. */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface InstallDetected {
  platform: InstallPlatform | null;
  standalone: boolean;
  /** iPhone, mais dans Chrome, Firefox ou le navigateur d'une autre appli. */
  iosNotSafari: boolean;
}

function detect(): InstallDetected {
  const ua = navigator.userAgent;
  // iPadOS se presente comme un Mac : on le reconnait a l'ecran tactile.
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const iosNotSafari = ios && /CriOS|FxiOS|EdgiOS|OPiOS|GSA|FBAN|FBAV|Instagram|Line\//.test(ua);
  return { platform: ios ? "ios" : android ? "android" : null, standalone, iosNotSafari };
}

// Le telephone ne change pas pendant la visite : lu une fois, puis garde
// (useSyncExternalStore attend la meme reference a chaque lecture).
let cached: InstallDetected | null = null;
const readDetected = () => (cached ??= detect());
const noopSubscribe = () => () => {};

/** null tant que le composant n'est pas monte (le serveur ne sait rien). */
export function useInstallDetected(): InstallDetected | null {
  return useSyncExternalStore(noopSubscribe, readDetected, () => null);
}

// --- L'evenement d'installation et l'installation elle-meme ---

let promptEvent: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    promptEvent = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    installed = true;
    notify();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** L'evenement de Chrome s'il en a envoye un : l'installation en un geste. */
export function useInstallPrompt(): BeforeInstallPromptEvent | null {
  return useSyncExternalStore(subscribe, () => promptEvent, () => null);
}

/** Vrai une fois l'app installee pendant cette visite (`appinstalled`). */
export function useJustInstalled(): boolean {
  return useSyncExternalStore(subscribe, () => installed, () => false);
}

/** Ouvre la fenetre d'installation du navigateur ; vrai si acceptee. */
export async function promptInstall(): Promise<boolean> {
  const event = promptEvent;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  // L'evenement ne sert qu'une fois, accepte ou non.
  promptEvent = null;
  if (outcome === "accepted") installed = true;
  notify();
  return outcome === "accepted";
}

// --- L'encart de l'Accueil, refuse pour de bon sur cet appareil ---

const DISMISSED_KEY = "ostinara_install_prompt_dismissed";
let dismissed: boolean | null = null;

function readDismissed(): boolean {
  if (dismissed === null) {
    try {
      dismissed = localStorage.getItem(DISMISSED_KEY) === "true";
    } catch {
      dismissed = false;
    }
  }
  return dismissed;
}

export function dismissInstallPrompt() {
  dismissed = true;
  try {
    localStorage.setItem(DISMISSED_KEY, "true");
  } catch {
    // Sans stockage, l'encart reviendra au prochain lancement : tant pis.
  }
  notify();
}

/**
 * L'encart d'installation doit-il s'afficher ? Pas dans l'app installee,
 * pas apres un refus, et sur ordinateur seulement si le navigateur sait
 * installer en un geste.
 */
export function useShowInstallPrompt(): boolean {
  const detected = useInstallDetected();
  const event = useInstallPrompt();
  const justInstalled = useJustInstalled();
  const isDismissed = useSyncExternalStore(subscribe, readDismissed, () => true);
  if (!detected || detected.standalone || justInstalled || isDismissed) return false;
  return detected.platform !== null || event !== null;
}

/** La ligne « Installer l'app » des Reglages : cachee dans l'app installee. */
export function useCanOfferInstall(): boolean {
  const detected = useInstallDetected();
  const justInstalled = useJustInstalled();
  return detected !== null && !detected.standalone && !justInstalled;
}
