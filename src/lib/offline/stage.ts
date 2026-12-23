/**
 * Le mode scene sans reseau.
 *
 * La page d'une setlist porte deja toutes ses feuilles : il suffit que le
 * service worker en garde la copie. Arriver par un lien de l'app ne la met pas
 * dans son cache (ce n'est pas une navigation du navigateur), on l'y range donc
 * soi-meme. La copie sert 7 jours, comme les autres pages.
 *
 * Les reglages changes sans reseau attendent ici, et partent a la prochaine
 * ouverture en ligne.
 */
import { stageHref } from "@/lib/stage";

const PAGES_CACHE = "pages";
const LIST_KEY = "ostinara_stage_saved";
const PENDING_KEY = "ostinara_stage_pending";

export interface SavedStage {
  id: string;
  name: string;
  savedAt: number;
}

export interface StageSettings {
  transpose?: number;
  scrollSeconds?: number | null;
  preferMine?: boolean;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Stockage bloque : rien n'est garde.
  }
}

/** Range la page pour le hors ligne. Faux : elle ne marchera pas sans reseau. */
export async function keepStageOffline(id: string, name: string): Promise<boolean> {
  try {
    // Sans service worker (premiere visite, developpement), le cache ne servirait a rien.
    if (typeof caches === "undefined" || !navigator.serviceWorker?.controller) return false;
    const url = new URL(stageHref(id), window.location.origin).href;
    const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "text/html" } });
    if (!response.ok || response.redirected) return false;
    const cache = await caches.open(PAGES_CACHE);
    await cache.put(url, response);
    const others = listSavedStages().filter((stage) => stage.id !== id);
    writeJson(LIST_KEY, [{ id, name, savedAt: Date.now() }, ...others].slice(0, 20));
    return true;
  } catch {
    // Pas de reseau : la copie d'avant sert encore, c'est meme elle qu'on lit.
    return listSavedStages().some((stage) => stage.id === id);
  }
}

const KEPT_MS = 7 * 24 * 60 * 60 * 1000;

/** Les setlists ouvrables sans reseau, la derniere preparee d'abord. */
export function listSavedStages(): SavedStage[] {
  return readJson<SavedStage[]>(LIST_KEY, []).filter((stage) => Date.now() - stage.savedAt < KEPT_MS);
}

export function readPendingSettings(): Record<string, StageSettings> {
  return readJson<Record<string, StageSettings>>(PENDING_KEY, {});
}

export function setPendingSettings(targetId: string, settings: StageSettings | null): void {
  const all = readPendingSettings();
  if (settings) all[targetId] = { ...all[targetId], ...settings };
  else delete all[targetId];
  writeJson(PENDING_KEY, all);
}

/** A la deconnexion, avec le reste des copies du compte. */
export function clearSavedStages(): void {
  try {
    window.localStorage.removeItem(LIST_KEY);
    window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // Rien a effacer.
  }
}
