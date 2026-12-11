"use client";

/** Local-first clip storage: recordings live in IndexedDB until the server confirms the upload. */

export type LocalClip = {
  id: string;
  roomId: string;
  blob: Blob;
  mime: string;
  durationSec: number;
  createdAt: number;
  error?: string;
};

const DB = "room-clips";
const STORE = "clips";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const s = req.result.createObjectStore(STORE, { keyPath: "id" });
      s.createIndex("roomId", "roomId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(r.result);
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}

export const saveClip = (c: LocalClip) => tx("readwrite", (s) => s.put(c)).then(() => undefined);
export const deleteClip = (id: string) => tx("readwrite", (s) => s.delete(id)).then(() => undefined);
export const listClips = (roomId: string) =>
  tx<LocalClip[]>("readonly", (s) => s.index("roomId").getAll(roomId));
