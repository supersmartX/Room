import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { REC_ID_RE } from "@/lib/config";
import { fail } from "@/lib/http";
import { loadRoom, pendingKey, recFileKey, recMetaKey } from "@/lib/rooms";
import { diskFilePath, ensureDirFor, getJson, signedReadUrl, storageMode } from "@/lib/storage";
import type { RecordingMeta } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; rid: string }> };

/** Disk driver only: receives the upload stream. (With S3 the browser PUTs straight to the bucket.) */
export async function PUT(req: Request, ctx: Ctx) {
  const { id, rid } = await ctx.params;
  if (storageMode !== "disk") return fail(404, "not_found", "Not available.");
  if (!REC_ID_RE.test(rid)) return fail(404, "not_found", "Unknown recording.");
  const state = await loadRoom(id);
  if (state.status !== "ok") return fail(state.status === "expired" ? 410 : 404, state.status, "Room unavailable.");

  const pending = await getJson<RecordingMeta>(pendingKey(id, rid));
  if (!pending) return fail(404, "not_found", "Unknown upload.");
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (type !== pending.contentType) return fail(415, "unsupported_type", "Content type mismatch.");
  if (!req.body) return fail(400, "bad_request", "Empty body.");

  const finalPath = await ensureDirFor(recFileKey(id, rid, pending.ext));
  const tmp = `${finalPath}.part`;
  let received = 0;
  const cap = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      received += chunk.length;
      if (received > pending.size) cb(new Error("too_large"));
      else cb(null, chunk);
    },
  });
  try {
    await pipeline(
      Readable.fromWeb(req.body as import("node:stream/web").ReadableStream),
      cap,
      createWriteStream(tmp),
    );
    await fs.rename(tmp, finalPath);
  } catch {
    await fs.rm(tmp, { force: true });
    return fail(413, "upload_failed", "Upload failed or exceeded the declared size.");
  }
  return new Response(null, { status: 200, headers: { "Cache-Control": "no-store" } });
}

/** Stream (inline) or download a recording. S3 mode redirects to a presigned URL. */
export async function GET(req: Request, ctx: Ctx) {
  const { id, rid } = await ctx.params;
  if (!REC_ID_RE.test(rid)) return fail(404, "not_found", "Unknown recording.");
  const state = await loadRoom(id);
  if (state.status !== "ok") return fail(state.status === "expired" ? 410 : 404, state.status, "Room unavailable.");
  const meta = await getJson<RecordingMeta>(recMetaKey(id, rid));
  if (!meta) return fail(404, "not_found", "Unknown recording.");

  const download = new URL(req.url).searchParams.get("download") === "1";
  const filename = `room-${id}-${rid}.${meta.ext}`;
  const key = recFileKey(id, rid, meta.ext);

  const signed = await signedReadUrl(key, { contentType: meta.contentType, filename: download ? filename : undefined });
  if (signed) return Response.redirect(signed, 302);

  const path = diskFilePath(key);
  let size: number;
  try {
    size = (await fs.stat(path)).size;
  } catch {
    return fail(404, "not_found", "File missing.");
  }

  const headers: Record<string, string> = {
    "Content-Type": meta.contentType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  if (download) headers["Content-Disposition"] = `attachment; filename="${filename}"`;

  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  let start = 0;
  let end = size - 1;
  let status = 200;
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(Number(range[2]), size - 1);
    } else {
      start = Math.max(size - Number(range[2]), 0);
    }
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    status = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = String(end - start + 1);
  const stream = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream;
  return new Response(stream, { status, headers });
}
