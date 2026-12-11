import { LIMITS } from "@/lib/config";
import { fail, json } from "@/lib/http";
import { listRecordings, loadRoom, usageOf, withUrls } from "@/lib/rooms";
import type { RoomResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const state = await loadRoom(id);
  if (state.status === "missing") return fail(404, "not_found", "This room doesn't exist.");
  if (state.status === "expired") return fail(410, "expired", "This room has expired.");
  const recs = await listRecordings(id);
  const body: RoomResponse = {
    room: state.room,
    recordings: await withUrls(id, recs),
    usage: usageOf(recs),
    limits: { maxClipBytes: LIMITS.maxClipBytes, maxClipSeconds: LIMITS.maxClipSeconds },
  };
  return json(body);
}
