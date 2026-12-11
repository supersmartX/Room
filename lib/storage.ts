import "server-only";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Minimal object-store abstraction. Two real drivers:
 *  - S3-compatible (R2 / S3 / B2 / MinIO): browser uploads directly via presigned URLs.
 *  - Local disk: for single-host deployments (Docker/VPS with a volume) and local dev.
 * Room metadata is stored as small JSON objects — no database needed.
 */

export type ListedObject = { key: string; size: number };

const bucket = process.env.S3_BUCKET;
export const storageMode: "s3" | "disk" = bucket ? "s3" : "disk";

let _s3: S3Client | null = null;
function s3(): S3Client {
  if (!_s3) {
    _s3 = new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials:
        process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
          ? {
              accessKeyId: process.env.S3_ACCESS_KEY_ID,
              secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
            }
          : undefined,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return _s3;
}

const root = path.resolve(/*turbopackIgnore: true*/ process.env.ROOM_DATA_DIR || (process.env.VERCEL ? "/tmp/.data" : ".data"));
// Keys are built only from validated ids, but guard anyway.
function diskPath(key: string): string {
  const p = path.resolve(root, key);
  if (!p.startsWith(root + path.sep)) throw new Error("Invalid key");
  return p;
}

export async function getJson<T>(key: string): Promise<T | null> {
  if (storageMode === "s3") {
    try {
      const res = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      return JSON.parse((await res.Body?.transformToString()) ?? "null") as T;
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  }
  try {
    return JSON.parse(await fs.readFile(diskPath(key), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

export async function putJson(key: string, value: unknown): Promise<void> {
  const body = JSON.stringify(value);
  if (storageMode === "s3") {
    await s3().send(
      new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: "application/json" }),
    );
    return;
  }
  const p = diskPath(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, body);
}

export async function head(key: string): Promise<{ size: number } | null> {
  if (storageMode === "s3") {
    try {
      const r = await s3().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return { size: r.ContentLength ?? 0 };
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  }
  try {
    return { size: (await fs.stat(diskPath(key))).size };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

export async function list(prefix: string): Promise<ListedObject[]> {
  const out: ListedObject[] = [];
  if (storageMode === "s3") {
    let token: string | undefined;
    do {
      const r = await s3().send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
      );
      for (const o of r.Contents ?? []) if (o.Key) out.push({ key: o.Key, size: o.Size ?? 0 });
      token = r.IsTruncated ? r.NextContinuationToken : undefined;
    } while (token);
    return out;
  }
  async function walk(dir: string) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) await walk(full);
      else {
        const key = path.relative(root, full).split(path.sep).join("/");
        if (key.startsWith(prefix)) out.push({ key, size: (await fs.stat(full)).size });
      }
    }
  }
  await walk(root);
  return out;
}

export async function deletePrefix(prefix: string): Promise<void> {
  const objs = await list(prefix);
  if (storageMode === "s3") {
    for (let i = 0; i < objs.length; i += 1000) {
      await s3().send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: objs.slice(i, i + 1000).map((o) => ({ Key: o.key })) },
        }),
      );
    }
    return;
  }
  await fs.rm(diskPath(prefix.replace(/\/$/, "")), { recursive: true, force: true });
}

export async function deleteKey(key: string): Promise<void> {
  if (storageMode === "s3") {
    await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return;
  }
  await fs.rm(diskPath(key), { force: true });
}

/** Where the browser should PUT the video. */
export async function uploadTarget(
  key: string,
  contentType: string,
  localPath: string,
): Promise<{ url: string; headers: Record<string, string> }> {
  if (storageMode === "s3") {
    const url = await getSignedUrl(
      s3(),
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
      { expiresIn: 60 * 30, signableHeaders: new Set(["content-type"]) },
    );
    return { url, headers: { "Content-Type": contentType } };
  }
  return { url: localPath, headers: { "Content-Type": contentType } };
}

/** Presigned GET for S3; null for disk (caller streams the file itself). */
export async function signedReadUrl(
  key: string,
  opts: { filename?: string; contentType: string },
): Promise<string | null> {
  if (storageMode !== "s3") return null;
  return getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentType: opts.contentType,
      ResponseContentDisposition: opts.filename
        ? `attachment; filename="${opts.filename}"`
        : undefined,
    }),
    { expiresIn: 60 * 60 },
  );
}

export function diskFilePath(key: string): string {
  return diskPath(key);
}

export async function ensureDirFor(key: string): Promise<string> {
  const p = diskPath(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  return p;
}

function isNotFound(e: unknown): boolean {
  const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
  return err?.name === "NoSuchKey" || err?.name === "NotFound" || err?.$metadata?.httpStatusCode === 404;
}
