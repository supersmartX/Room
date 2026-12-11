import { ALLOWED_TYPES, LIMITS, REC_ID_RE } from "@/lib/config";
import { clientIp, fail, json, rateLimit } from "@/lib/http";
import { newId } from "@/lib/ids";
import { listRecordings, loadRoom, pendingKey, recFileKey, usageOf } from "@/lib/rooms";
import { putJson, uploadTarget } from "@/lib/storage";

export const runtime = "nodejs";

/** Step 1 of upload: validate limits, reserve a recording id, return where to PUT the file. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!rateLimit(`upload:${clientIp(req)}`, 120, 60 * 60 * 1000)) {
    return fail(429, "rate_limited", "Too many uploads. Try again shortly.");
  }
  const state = await loadRoom(id);
  if (state.status === "missing") return fail(404, "not_found", "This room doesn't exist.");
  if (state.status === "expired") return fail(410, "expired", "This room has expired.");

  let body: { size?: unknown; contentType?: unknown; durationSec?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail(400, "bad_request", "Invalid request.");
  }
  const size = Number(body.size);
  const duration = Number(body.durationSec);
  const baseType =
    typeof body.contentType === "string" ? body.contentType.split(";")[0].trim().toLowerCase() : "";
  const ext = ALLOWED_TYPES[baseType];

  if (!ext) return fail(415, "unsupported_type", "That video format isn't supported.");
  if (!Number.isInteger(size) || size <= 0) return fail(400, "bad_size", "Empty recording.");
  if (size > LIMITS.maxClipBytes) {
    return fail(413, "clip_too_large", `Clips can be up to ${Math.round(LIMITS.maxClipBytes / 1048576)} MB.`);
  }
  if (!Number.isFinite(duration) || duration < 0 || duration > LIMITS.maxClipSeconds + 5) {
    return fail(413, "clip_too_long", `Clips can be up to ${LIMITS.maxClipSeconds} seconds.`);
  }

  const usage = usageOf(await listRecordings(id));
  if (usage.clips >= usage.maxClips) {
    return fail(413, "room_full", "This room has reached its clip limit.");
  }
  if (usage.bytes + size > usage.maxBytes) {
    return fail(413, "storage_full", "This room has run out of storage.");
  }

  const rid = newId(12);
  if (!REC_ID_RE.test(rid)) return fail(500, "server_error", "Could not create recording.");
  await putJson(pendingKey(id, rid), {
    id: rid,
    ext,
    contentType: baseType,
    size,
    durationSec: Math.round(duration * 10) / 10,
    createdAt: Date.now(),
  });
  const target = await uploadTarget(
    recFileKey(id, rid, ext),
    baseType,
    `/api/rooms/${id}/recordings/${rid}/file`,
  );
  return json({ recordingId: rid, upload: { ...target, method: "PUT" } }, 201);
}
