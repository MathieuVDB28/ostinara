/**
 * La file des modifications faites sans reseau, sur l'appareil.
 *
 * Une base a part du magasin hors ligne : en changer la version le rendrait
 * illisible a un onglet reste sur l'ancienne version de l'app, qui perdrait
 * alors ses sessions en silence.
 */
import type { QueuedChange } from "./changes";

const DB_NAME = "ostinara-changes";
const STORE = "changes";

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: ["userId", "key"] });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request ? request.result : undefined);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Celles de ce compte, dans l'ordre ou elles ont ete faites. */
export async function readChanges(userId: string): Promise<QueuedChange[]> {
  try {
    const all = (await run<QueuedChange[]>("readonly", (store) => store.getAll())) ?? [];
    return all.filter((entry) => entry.userId === userId).sort((a, b) => a.changedAt - b.changedAt);
  } catch {
    return [];
  }
}

/** Leve si l'appareil refuse : ne jamais dire « gardee » a tort. */
export async function putChange(entry: QueuedChange): Promise<void> {
  await run("readwrite", (store) => {
    store.put(entry);
  });
}

/** Retire l'entree, sauf si elle a ete modifiee depuis qu'on l'a lue. */
export async function removeChange(entry: QueuedChange): Promise<void> {
  await run("readwrite", (store) => {
    const key = [entry.userId, entry.key];
    const current = store.get(key);
    current.onsuccess = () => {
      if ((current.result as QueuedChange | undefined)?.changedAt === entry.changedAt) store.delete(key);
    };
  });
}

/** Sans `userId` : toutes, a la suppression du compte. */
export async function clearChanges(userId?: string): Promise<void> {
  try {
    if (!userId) {
      await run("readwrite", (store) => {
        store.clear();
      });
      return;
    }
    for (const entry of await readChanges(userId)) await removeChange(entry);
  } catch {
    // Rien a effacer.
  }
}
