/**
 * Le fichier audio (ou video) d'un morceau, garde sur l'appareil.
 *
 * Jamais envoye : c'est souvent l'enregistrement du commerce. Une base
 * IndexedDB a part du magasin hors ligne, qui se vide a la deconnexion : ici
 * chaque fichier porte l'id de son compte, et n'est lu que par lui. Il part
 * avec le compte (suppression) ou quand on le retire.
 */

const DB_NAME = "ostinara-practice";
const STORE = "files";

/** Au-dela, un telephone peut refuser d'ecrire. */
export const PRACTICE_FILE_MAX_BYTES = 300 * 1024 * 1024;

export interface PracticeFile {
  name: string;
  type: string;
  blob: Blob;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

const keyOf = (userId: string, songId: string) => `${userId}:${songId}`;

export async function readPracticeFile(userId: string, songId: string): Promise<PracticeFile | null> {
  try {
    return (await run<PracticeFile | undefined>("readonly", (store) => store.get(keyOf(userId, songId)))) ?? null;
  } catch {
    // Navigation privee ou stockage bloque : comme s'il n'y en avait pas.
    return null;
  }
}

export interface StoredPracticeFile {
  songId: string;
  name: string;
  bytes: number;
}

/** Tous mes fichiers de cet appareil, avec leur taille. */
export async function listPracticeFiles(userId: string): Promise<StoredPracticeFile[]> {
  try {
    const keys = await run("readonly", (store) => store.getAllKeys());
    const mine = keys.map(String).filter((key) => key.startsWith(`${userId}:`)).map((key) => key.slice(userId.length + 1));
    const files = await Promise.all(mine.map(async (songId) => ({ songId, file: await readPracticeFile(userId, songId) })));
    return files.flatMap(({ songId, file }) => (file ? [{ songId, name: file.name, bytes: file.blob.size }] : []));
  } catch {
    return [];
  }
}

/** Leve si l'appareil refuse (plein, stockage bloque) : a dire a l'utilisateur. */
export async function savePracticeFile(userId: string, songId: string, file: File): Promise<PracticeFile> {
  const entry: PracticeFile = { name: file.name, type: file.type, blob: file };
  await run("readwrite", (store) => store.put(entry, keyOf(userId, songId)));
  // Demande au navigateur de ne pas l'effacer de lui-meme quand la place manque.
  void navigator.storage?.persist?.().catch(() => false);
  return entry;
}

export async function removePracticeFile(userId: string, songId: string): Promise<void> {
  await run("readwrite", (store) => store.delete(keyOf(userId, songId)));
}

/** Tous les fichiers de cet appareil : a la suppression du compte. */
export async function purgePracticeFiles(): Promise<void> {
  try {
    await run("readwrite", (store) => store.clear());
  } catch {
    // Rien a effacer.
  }
}
