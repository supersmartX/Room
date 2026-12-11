"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { deleteClip, listClips, saveClip, type LocalClip } from "./clip-db";
import { UploadError, uploadClip } from "./upload";
import type { Recording } from "./types";

export type QueueItem = LocalClip & { progress: number; uploading: boolean };

/**
 * Persistent upload queue for one room. Clips are written to IndexedDB first,
 * uploaded one at a time, removed only after the server confirms, and retried
 * automatically when the connection returns.
 */
export function useUploadQueue(roomId: string, onUploaded: (recording: Recording) => void) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [storageError, setStorageError] = useState(false);
  const running = useRef(false);
  const itemsRef = useRef<QueueItem[]>([]);
  const onUploadedRef = useRef<(recording: Recording) => void>(onUploaded);
  useEffect(() => {
    onUploadedRef.current = onUploaded;
  }, [onUploaded]);

  const update = useCallback((fn: (prev: QueueItem[]) => QueueItem[]) => {
    itemsRef.current = fn(itemsRef.current);
    setItems(itemsRef.current);
  }, []);

  const patch = useCallback(
    (id: string, p: Partial<QueueItem>) =>
      update((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i))),
    [update],
  );

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      for (;;) {
        if (typeof navigator !== "undefined" && !navigator.onLine) break;
        const next = itemsRef.current.find((i) => !i.error && !i.uploading);
        if (!next) break;
        patch(next.id, { uploading: true, progress: 0 });
        try {
          const recording = await uploadClip(roomId, next.blob, next.mime, next.durationSec, (f) =>
            patch(next.id, { progress: f }),
          );
          await deleteClip(next.id).catch(() => {});
          update((prev) => prev.filter((i) => i.id !== next.id));
          onUploadedRef.current(recording);
        } catch (e) {
          const err = e instanceof UploadError ? e : new UploadError("Upload failed.", true);
          if (err.retryable) {
            patch(next.id, { uploading: false, progress: 0 });
            // Back off, then loop again (or stop if offline).
            await new Promise((r) => setTimeout(r, navigator.onLine ? 4000 : 500));
            if (!navigator.onLine) break;
          } else {
            patch(next.id, { uploading: false, error: err.message });
          }
        }
      }
    } finally {
      running.current = false;
    }
  }, [roomId, patch, update]);

  useEffect(() => {
    let alive = true;
    listClips(roomId)
      .then((clips) => {
        if (!alive) return;
        update(() => clips.sort((a, b) => a.createdAt - b.createdAt).map((c) => ({ ...c, progress: 0, uploading: false })));
        void run();
      })
      .catch(() => {});
    const onOnline = () => void run();
    window.addEventListener("online", onOnline);
    return () => {
      alive = false;
      window.removeEventListener("online", onOnline);
    };
  }, [roomId, run, update]);

  const enqueue = useCallback(
    async (blob: Blob, mime: string, durationSec: number) => {
      const clip: LocalClip = {
        id: crypto.randomUUID(),
        roomId,
        blob,
        mime,
        durationSec,
        createdAt: Date.now(),
      };
      try {
        await saveClip(clip);
      } catch {
        // IndexedDB unavailable (e.g. private mode): still upload from memory.
        setStorageError(true);
      }
      update((prev) => [...prev, { ...clip, progress: 0, uploading: false }]);
      void run();
    },
    [roomId, run, update],
  );

  const retry = useCallback(
    (id: string) => {
      patch(id, { error: undefined });
      void run();
    },
    [patch, run],
  );

  const discard = useCallback(
    async (id: string) => {
      await deleteClip(id).catch(() => {});
      update((prev) => prev.filter((i) => i.id !== id));
    },
    [update],
  );

  return { items, enqueue, retry, discard, storageError };
}
