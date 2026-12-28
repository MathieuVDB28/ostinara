/**
 * Les enregistrements d'un groupe gardes sur l'appareil, pour les reecouter
 * sans reseau. Effaces tout seuls 7 jours apres la repete ou le concert, sauf
 * ceux qu'on choisit de garder. Fiches et fichiers sont ranges a part : lister
 * ne charge aucun son.
 */
import type { SavedRecording } from "@/types";

const DB_NAME = "ostinara-recordings";
const META = "recordings";
const FILES = "files";

/** Combien de temps ils restent apres l'evenement. */
export const RECORDING_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

async function run<T>(
  mode: IDBTransactionMode,
  action: (meta: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T> | void
): Promise<T | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(META, { keyPath: ["userId", "id"] });
      request.result.createObjectStore(FILES);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction([META, FILES], mode);
      const request = action(transaction.objectStore(META), transaction.objectStore(FILES));
      transaction.oncomplete = () => resolve(request ? request.result : undefined);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Perime : son evenement est passe depuis 7 jours, et on ne l'a pas garde. */
export function isExpired(recording: Pick<SavedRecording, "kept" | "until">, now = Date.now()): boolean {
  return !recording.kept && recording.until < now;
}

export async function listRecordings(userId: string): Promise<SavedRecording[]> {
  try {
    const all = (await run<SavedRecording[]>("readonly", (meta) => meta.getAll())) ?? [];
    return all.filter((one) => one.userId === userId).sort((a, b) => a.title.localeCompare(b.title));
  } catch {
    return [];
  }
}

export async function readRecordingFile(userId: string, id: string): Promise<Blob | null> {
  try {
    return (await run<Blob | undefined>("readonly", (_meta, files) => files.get([userId, id]))) ?? null;
  } catch {
    return null;
  }
}

/** Leve si l'appareil refuse (plein, stockage bloque). */
export async function saveRecording(recording: SavedRecording, file: Blob): Promise<void> {
  await run("readwrite", (meta, files) => {
    meta.put(recording);
    files.put(file, [recording.userId, recording.id]);
  });
  void navigator.storage?.persist?.().catch(() => false);
}

/** La fiche seule : la garder, ou repousser son effacement. */
export async function updateRecording(recording: SavedRecording): Promise<void> {
  await run("readwrite", (meta) => {
    meta.put(recording);
  });
}

export async function removeRecording(userId: string, id: string): Promise<void> {
  await run("readwrite", (meta, files) => {
    meta.delete([userId, id]);
    files.delete([userId, id]);
  });
}

/** Le menage : ce qui est perime, et ce que `readable` ne contient plus (groupe quitte, fichier supprime). */
export async function cleanRecordings(userId: string, readable?: Set<string>): Promise<void> {
  try {
    for (const one of await listRecordings(userId)) {
      if (isExpired(one) || (readable && !readable.has(one.id))) await removeRecording(userId, one.id);
    }
  } catch {
    // La prochaine ouverture recommencera.
  }
}

/** Sans `userId` : tous, a la suppression du compte. */
export async function purgeRecordings(userId?: string): Promise<void> {
  try {
    if (userId) {
      for (const one of await listRecordings(userId)) await removeRecording(userId, one.id);
      return;
    }
    await run("readwrite", (meta, files) => {
      meta.clear();
      files.clear();
    });
  } catch {
    // Rien a effacer.
  }
}

/**
 * Telecharger un fichier en suivant l'avancement. Leve si le reseau lache, si
 * on arrete, ou si le fichier arrive incomplet : un son coupe ne se garde pas.
 */
export async function downloadFile(url: string, type: string, onBytes: (loaded: number) => void, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(`Download failed (${response.status})`);
  const expected = Number(response.headers.get("content-length")) || null;
  const reader = response.body.getReader();
  const parts: Blob[] = [];
  let chunks: BlobPart[] = [];
  let waiting = 0;
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value as BlobPart);
    waiting += value.byteLength;
    loaded += value.byteLength;
    // Par blocs de 8 Mo : le navigateur peut les ecrire sur le disque.
    if (waiting > 8 * 1024 * 1024) {
      parts.push(new Blob(chunks));
      chunks = [];
      waiting = 0;
    }
    onBytes(loaded);
  }
  if (loaded === 0 || (expected !== null && !response.headers.get("content-encoding") && loaded !== expected)) {
    throw new Error("Incomplete download");
  }
  return new Blob([...parts, ...chunks], { type });
}
