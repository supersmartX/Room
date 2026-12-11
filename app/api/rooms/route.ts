import { LIMITS } from "@/lib/config";
import { clientIp, fail, json, rateLimit } from "@/lib/http";
import { newId } from "@/lib/ids";
import { roomKey } from "@/lib/rooms";
import { putJson } from "@/lib/storage";
import type { Room } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!rateLimit(`create:${clientIp(req)}`, 20, 60 * 60 * 1000)) {
    return fail(429, "rate_limited", "Too many rooms created. Try again in a little while.");
  }
  let name = "";
  try {
    const body = (await req.json()) as { name?: unknown };
    name = typeof body.name === "string" ? body.name : "";
  } catch {
    return fail(400, "bad_request", "Invalid request.");
  }
  name = name.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!name) return fail(400, "name_required", "Give your room a name.");

  const now = Date.now();
  const room: Room = {
    id: newId(10),
    name,
    createdAt: now,
    expiresAt: now + LIMITS.ttlHours * 3600 * 1000,
  };
  await putJson(roomKey(room.id), room);
  return json({ room }, 201);
}
