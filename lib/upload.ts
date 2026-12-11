"use client";

import type { Recording } from "./types";

export class UploadError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
    public readonly code?: string,
  ) {
    super(message);
  }
}

async function api<T>(url: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new UploadError("You're offline. We'll retry when you're back.", true, "network");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { message?: string }).message ?? "Something went wrong.";
    const code = (data as { error?: string }).error;
    // 4xx (except 408/429) are permanent: limits, expiry, bad type.
    const retryable = res.status >= 500 || res.status === 408 || res.status === 429 || code === "not_uploaded";
    throw new UploadError(msg, retryable, code);
  }
  return data as T;
}

function put(
  url: string,
  headers: Record<string, string>,
  blob: Blob,
  onProgress: (f: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new UploadError("Upload was rejected. Please try again.", xhr.status >= 500, "put_failed"));
    xhr.onerror = () => reject(new UploadError("Connection lost during upload.", true, "network"));
    xhr.ontimeout = () => reject(new UploadError("Upload timed out.", true, "network"));
    xhr.send(blob);
  });
}

export async function uploadClip(
  roomId: string,
  blob: Blob,
  mime: string,
  durationSec: number,
  onProgress: (fraction: number) => void,
): Promise<Recording> {
  const init = await api<{
    recordingId: string;
    upload: { url: string; method: "PUT"; headers: Record<string, string> };
  }>(`/api/rooms/${roomId}/recordings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ size: blob.size, contentType: mime, durationSec }),
  });
  await put(init.upload.url, init.upload.headers, blob, onProgress);
  const done = await api<{ recording: Recording }>(
    `/api/rooms/${roomId}/recordings/${init.recordingId}/complete`,
    { method: "POST" },
  );
  return done.recording;
}
