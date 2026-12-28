/** Les repetes et concerts deja prepares sur cet appareil : l'encart de l'accueil n'en parle plus. */
const KEY = "ostinara_prepared";
const KEPT_MS = 30 * 24 * 60 * 60 * 1000;

function read(): Record<string, number> {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

export function isPrepared(eventKey: string): boolean {
  return eventKey in read();
}

export function markPrepared(eventKey: string): void {
  try {
    const recent = Object.entries(read()).filter(([, at]) => Date.now() - at < KEPT_MS);
    window.localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(recent), [eventKey]: Date.now() }));
  } catch {
    // Stockage bloque : l'encart restera.
  }
}

export function clearPrepared(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Rien a effacer.
  }
}

/** La cle d'une repete est celle de l'agenda ; un concert, c'est sa setlist. */
export function preparationHref(setlistId: string, rehearsalId?: string | null): string {
  return `/preparer/${setlistId}${rehearsalId ? `?repete=${rehearsalId}` : ""}`;
}
