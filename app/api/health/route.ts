import { json } from "@/lib/http";
import { storageMode } from "@/lib/storage";

export const runtime = "nodejs";

export function GET() {
  return json({ ok: true, storage: storageMode });
}
