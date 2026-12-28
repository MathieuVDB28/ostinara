/**
 * Les partitions PDF d'un morceau, gardees sur l'appareil.
 *
 * Jamais envoyees : ce sont souvent des partitions du commerce. Comme les
 * fichiers du lecteur (`practice-files.ts`), chacune porte l'id de son compte
 * et n'est lue que par lui. Les fichiers sont ranges a part des fiches : lister
 * les partitions ne charge aucun PDF.
 *
 * Une partition se retrouve par le morceau de la biblio, ou par titre et
 * artiste : la meme s'ouvre donc depuis la fiche du repertoire d'un groupe.
 */
import { rehearsalSongKey } from "@/lib/rehearsal-log";

const DB_NAME = "ostinara-sheets";
const META = "sheets";
const FILES = "files";

export const SHEET_MAX_BYTES = 25 * 1024 * 1024;
export const SHEETS_PER_SONG = 5;
export const SHEET_NAME_MAX = 80;

export interface SheetSong {
  /** Le morceau de la biblio ; absent depuis le repertoire d'un groupe. */
  songId?: string;
  title: string;
  artist?: string | null;
}

export interface SongSheet {
  id: string;
  userId: string;
  songId: string | null;
  songKey: string;
  name: string;
  pages: number;
  addedAt: number;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(META, { keyPath: "id" }).createIndex("userId", "userId");
      request.result.createObjectStore(FILES);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Une transaction sur les deux magasins : la fiche et son fichier vont ensemble. */
async function run<T>(
  mode: IDBTransactionMode,
  action: (meta: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T> | void
): Promise<T | undefined> {
  const db = await open();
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

export async function listSheets(userId: string, song: SheetSong): Promise<SongSheet[]> {
  try {
    const mine = (await run<SongSheet[]>("readonly", (meta) => meta.index("userId").getAll(userId))) ?? [];
    const key = rehearsalSongKey(song.title, song.artist);
    return mine
      .filter((sheet) => (song.songId && sheet.songId === song.songId) || sheet.songKey === key)
      .sort((a, b) => a.addedAt - b.addedAt);
  } catch {
    // Navigation privee ou stockage bloque : comme s'il n'y en avait pas.
    return [];
  }
}

/** Ce compte a-t-il des partitions sur cet appareil ? */
export async function hasSheets(userId: string): Promise<boolean> {
  try {
    return ((await run<number>("readonly", (meta) => meta.index("userId").count(userId))) ?? 0) > 0;
  } catch {
    return false;
  }
}

export interface StoredSheet extends SongSheet {
  bytes: number;
}

/** Toutes mes partitions de cet appareil, avec leur taille. */
export async function listAllSheets(userId: string): Promise<StoredSheet[]> {
  try {
    const mine = (await run<SongSheet[]>("readonly", (meta) => meta.index("userId").getAll(userId))) ?? [];
    return await Promise.all(mine.map(async (sheet) => ({ ...sheet, bytes: (await readSheetFile(sheet.id))?.size ?? 0 })));
  } catch {
    return [];
  }
}

export async function readSheetFile(id: string): Promise<Blob | null> {
  try {
    return (await run<Blob | undefined>("readonly", (_meta, files) => files.get(id))) ?? null;
  } catch {
    return null;
  }
}

/** Leve si l'appareil refuse (plein, stockage bloque) : a dire a l'utilisateur. */
export async function addSheet(
  userId: string,
  song: SheetSong,
  input: { name: string; pages: number; file: Blob }
): Promise<SongSheet> {
  const sheet: SongSheet = {
    id: crypto.randomUUID(),
    userId,
    songId: song.songId ?? null,
    songKey: rehearsalSongKey(song.title, song.artist),
    name: input.name.trim().slice(0, SHEET_NAME_MAX),
    pages: input.pages,
    addedAt: Date.now(),
  };
  await run("readwrite", (meta, files) => {
    meta.put(sheet);
    files.put(input.file, sheet.id);
  });
  // Demande au navigateur de ne pas l'effacer de lui-meme quand la place manque.
  void navigator.storage?.persist?.().catch(() => false);
  return sheet;
}

export async function renameSheet(sheet: SongSheet, name: string): Promise<SongSheet> {
  const next = { ...sheet, name: name.trim().slice(0, SHEET_NAME_MAX) };
  await run("readwrite", (meta) => {
    meta.put(next);
  });
  return next;
}

export async function removeSheet(id: string): Promise<void> {
  await run("readwrite", (meta, files) => {
    meta.delete(id);
    files.delete(id);
  });
}

/** Toutes les partitions de cet appareil : a la suppression du compte. */
export async function purgeSheets(): Promise<void> {
  try {
    await run("readwrite", (meta, files) => {
      meta.clear();
      files.clear();
    });
  } catch {
    // Rien a effacer.
  }
}
