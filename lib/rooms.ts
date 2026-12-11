import "server-only";
import { LIMITS, REC_ID_RE, ROOM_ID_RE } from "./config";
import * as store from "./storage";
import type { Recording, RecordingMeta, Room, Usage } from "./types";

export const roomKey = (id: string) => `rooms/${id}/room.json`;
export const recPrefix = (id: string) => `rooms/${id}/rec/`;
export const recMetaKey = (id: string, rid: string) => `rooms/${id}/rec/${rid}.json`;
export const pendingKey = (id: string, rid: string) => `rooms/${id}/pending/${rid}.json`;
export const recFileKey = (id: string, rid: string, ext: string) => `rooms/${id}/rec/${rid}.${ext}`;

export type RoomState =
  | { status: "ok"; room: Room }
  | { status: "missing" }
  | { status: "expired" };

export async function loadRoom(id: string): Promise<RoomState> {
  if (!ROOM_ID_RE.test(id)) return { status: "missing" };
  const room = await store.getJson<Room>(roomKey(id));
  if (!room) return { status: "missing" };
  if (room.expiresAt <= Date.now()) {
    // Lazy deletion; the cron job and bucket lifecycle rules are the safety net.
    await store.deletePrefix(`rooms/${id}/`).catch(() => {});
    return { status: "expired" };
  }
  return { status: "ok", room };
}

export async function listRecordings(id: string): Promise<RecordingMeta[]> {
  const objs = await store.list(recPrefix(id));
  const metas = await Promise.all(
    objs
      .filter((o) => o.key.endsWith(".json"))
      .map((o) => store.getJson<RecordingMeta>(o.key)),
  );
  return metas
    .filter((m): m is RecordingMeta => !!m && REC_ID_RE.test(m.id))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function usageOf(recs: RecordingMeta[]): Usage {
  return {
    bytes: recs.reduce((s, r) => s + r.size, 0),
    clips: recs.length,
    maxBytes: LIMITS.maxRoomBytes,
    maxClips: LIMITS.maxClips,
  };
}

export async function withUrls(id: string, recs: RecordingMeta[]): Promise<Recording[]> {
  return Promise.all(
    recs.map(async (r) => {
      const base = `/api/rooms/${id}/recordings/${r.id}/file`;
      const name = `room-${id}-${r.id}.${r.ext}`;
      const inline = await store.signedReadUrl(recFileKey(id, r.id, r.ext), {
        contentType: r.contentType,
      });
      const dl = await store.signedReadUrl(recFileKey(id, r.id, r.ext), {
        contentType: r.contentType,
        filename: name,
      });
      return { ...r, url: inline ?? base, downloadUrl: dl ?? `${base}?download=1` };
    }),
  );
}
