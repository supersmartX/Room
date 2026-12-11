import { LIMITS, REC_ID_RE } from "@/lib/config";
import { fail, json } from "@/lib/http";
import {
  listRecordings,
  loadRoom,
  pendingKey,
  recFileKey,
  recMetaKey,
  usageOf,
  withUrls,
} from "@/lib/rooms";
import { deleteKey, getJson, head, putJson } from "@/lib/storage";
import type { RecordingMeta } from "@/lib/types";

export const runtime = "nodejs";

type Pending = RecordingMeta;

/** Step 3 of upload: confirm the object really exists with the promised size, then publish it to the gallery. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; rid: string }> }) {
  const { id, rid } = await ctx.params;
  if (!REC_ID_RE.test(rid)) return fail(404, "not_found", "Unknown recording.");
  const state = await loadRoom(id);
  if (state.status !== "ok") return fail(state.status === "expired" ? 410 : 404, state.status, "Room unavailable.");

  const existing = await getJson<RecordingMeta>(recMetaKey(id, rid));
  if (existing) return json({ recording: (await withUrls(id, [existing]))[0] });

  const pending = await getJson<Pending>(pendingKey(id, rid));
  if (!pending) return fail(404, "not_found", "Unknown upload.");

  const key = recFileKey(id, rid, pending.ext);
  const obj = await head(key);
  if (!obj) return fail(409, "not_uploaded", "The video hasn't finished uploading.");
  if (obj.size !== pending.size || obj.size > LIMITS.maxClipBytes) {
    await deleteKey(key).catch(() => {});
    return fail(422, "size_mismatch", "The upload was incomplete. Please try again.");
  }

  const usage = usageOf(await listRecordings(id));
  if (usage.clips >= usage.maxClips || usage.bytes + obj.size > usage.maxBytes) {
    await deleteKey(key).catch(() => {});
    return fail(413, "room_full", "This room is full.");
  }

  await putJson(recMetaKey(id, rid), pending);
  await deleteKey(pendingKey(id, rid)).catch(() => {});
  return json({ recording: (await withUrls(id, [pending]))[0] }, 201);
}
