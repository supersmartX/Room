import { fail, json } from "@/lib/http";
import { deletePrefix, getJson, list } from "@/lib/storage";
import type { Room } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Purges expired rooms. Call daily (Vercel Cron, system cron, etc.) with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail(503, "not_configured", "Set CRON_SECRET to enable cleanup.");
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return fail(401, "unauthorized", "Unauthorized.");

  const keys = (await list("rooms/")).filter((o) => o.key.endsWith("/room.json"));
  let purged = 0;
  for (const o of keys) {
    const room = await getJson<Room>(o.key);
    if (room && room.expiresAt <= Date.now()) {
      await deletePrefix(`rooms/${room.id}/`);
      purged++;
    }
  }
  return json({ checked: keys.length, purged });
}
