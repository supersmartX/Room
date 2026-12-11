"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBytes, formatDuration, formatRemaining, timeAgo } from "@/lib/format";
import { rememberRoom } from "@/lib/recent-rooms";
import type { RoomResponse, Recording } from "@/lib/types";
import { useUploadQueue } from "@/lib/use-upload-queue";
import { Icon } from "./icon";
import { Mark } from "./logo";
import { Recorder } from "./recorder";
import { ShareSheet } from "./share-sheet";
import { LiveMultiCamGrid } from "./LiveMultiCamGrid";
import { CrewPosterGallery } from "./CrewPosterGallery";

type Gone = "missing" | "expired";

export function RoomView({ id, justCreated }: { id: string; justCreated: boolean }) {
  const [data, setData] = useState<RoomResponse | null>(null);
  const [gone, setGone] = useState<Gone | null>(null);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [sharing, setSharing] = useState(justCreated);
  const [recording, setRecording] = useState(false);
  const loadingRef = useRef(false);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const res = await fetch(`/api/rooms/${id}`, { cache: "no-store" });
      if (res.status === 404) return setGone("missing");
      if (res.status === 410) return setGone("expired");
      if (!res.ok) throw new Error("bad");
      const d = (await res.json()) as RoomResponse;
      setData(d);
      setOffline(false);
      rememberRoom({ id: d.room.id, name: d.room.name, expiresAt: d.room.expiresAt });
    } catch {
      setOffline(true);
    } finally {
      loadingRef.current = false;
    }
  }, [id]);

  const queue = useUploadQueue(id, (recording: Recording) => {
    setData((prev: RoomResponse | null) => prev ? { ...prev, recordings: [...prev.recordings, recording] } : null);
  });

  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- initial data fetch
    const poll = setInterval(() => document.visibilityState === "visible" && void load(), 8000);
    const tick = setInterval(() => setNow(Date.now()), 30000);
    const onVis = () => document.visibilityState === "visible" && void load();
    const onNet = () => void load();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", () => setOffline(true));
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", onNet);
    };
  }, [load]);

  if (gone) return <Unavailable kind={gone} />;
  if (!data) {
    return (
      <main className="grid min-h-dvh place-items-center">
        {offline ? (
          <div className="px-8 text-center">
            <Mark size={96} className="mx-auto" />
            <h1 className="mt-4 text-2xl font-extrabold tracking-tight">You&apos;re offline</h1>
            <p className="mt-2 text-muted">Reconnect to open this room. Your saved clips will upload automatically.</p>
          </div>
        ) : (
          <div className="animate-float"><Mark size={72} /></div>
        )}
      </main>
    );
  }

  const { room, recordings, usage, limits } = data;
  const remaining = room.expiresAt - now;
  const full = usage.clips >= usage.maxClips || usage.bytes >= usage.maxBytes;
  const soon = remaining < 3 * 3600 * 1000;
  const pct = Math.min(100, Math.max((usage.bytes / usage.maxBytes) * 100, (usage.clips / usage.maxClips) * 100));

  return (
    <main className="mx-auto min-h-dvh w-full px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      <header className="flex items-center gap-3">
        <Link href="/" aria-label="ROOM home"><Mark size={34} /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-extrabold leading-tight tracking-tight">{room.name}</h1>
          <p className="flex items-center gap-1.5 text-xs font-bold text-muted">
            <span className={`size-2 rounded-full ${soon ? "animate-pulse-rec bg-coral" : "bg-lime"}`} />
            {formatRemaining(remaining)} · {recordings.length} {recordings.length === 1 ? "clip" : "clips"}
          </p>
        </div>
        <button onClick={() => setSharing(true)} className="btn btn-ghost !min-h-11 !px-4 text-sm">
          <Icon name="join-room" /> Invite
        </button>
      </header>

      {offline && (
        <p role="status" className="mt-4 rounded-2xl bg-sun/15 px-4 py-3 text-sm text-sun">
          You&apos;re offline. New clips are saved on this device and upload automatically when you reconnect.
        </p>
      )}
      {soon && (
        <p role="status" className="mt-4 rounded-2xl bg-coral/15 px-4 py-3 text-sm text-coral">
          This room clears {formatRemaining(remaining).replace(" left", "")} from now. Download any clips you want to keep.
        </p>
      )}

      <section aria-label="Live cameras" className="mt-5">
        <div className="mb-2 flex items-center gap-2">
          <span className="size-2 rounded-full bg-lime animate-pulse" aria-hidden />
          <h2 className="text-xs font-bold uppercase tracking-widest text-muted">Live now</h2>
        </div>
        <LiveMultiCamGrid roomId={id} />
      </section>

      <button
        onClick={() => setRecording(true)}
        disabled={full}
        className="btn btn-primary mt-5 w-full !min-h-16 text-xl"
      >
        <Icon name="capture-moment" className="size-7" />
        {full ? "Room is full" : "Record a clip"}
      </button>
      {full && (
        <p className="mt-2 text-center text-sm text-muted">
          This room hit its {usage.clips >= usage.maxClips ? "clip" : "storage"} limit. Download clips you want, or start a{" "}
          <Link href="/" className="font-bold text-lilac underline">new room</Link>.
        </p>
      )}

      {queue.items.length > 0 && (
        <section aria-label="Waiting to upload" className="mt-6 space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-muted">Saved on this device</h2>
          {queue.items.map((it) => (
            <div key={it.id} className="card p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold">
                  {formatDuration(it.durationSec)} · {formatBytes(it.blob.size)}
                </span>
                <span className={it.error ? "text-coral" : "text-lime"}>
                  {it.error ? "Couldn't upload" : it.uploading ? `Uploading ${Math.round(it.progress * 100)}%` : offline ? "Waiting for connection" : "Queued"}
                </span>
              </div>
              {(it.uploading || !it.error) && (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-cream/10">
                  <div className="h-full rounded-full bg-lime transition-[width]" style={{ width: `${it.uploading ? it.progress * 100 : 0}%` }} />
                </div>
              )}
              {it.error && (
                <>
                  <p className="mt-2 text-sm text-muted">{it.error}</p>
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => queue.retry(it.id)} className="btn btn-ghost !min-h-10 flex-1 text-sm">Retry</button>
                    <SaveLink blob={it.blob} mime={it.mime} />
                    <button onClick={() => queue.discard(it.id)} className="btn btn-ghost !min-h-10 flex-1 text-sm text-coral">Discard</button>
                  </div>
                </>
              )}
            </div>
          ))}
          {queue.storageError && <p className="text-xs text-muted">Private browsing detected — keep this tab open until uploads finish.</p>}
        </section>
      )}

      <section aria-label="Room gallery" className="mt-6">
        {recordings.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-12 text-center">
            <Icon name="people-in-room" className="size-10 text-lilac" />
            <p className="mt-4 text-lg font-extrabold tracking-tight">It&apos;s quiet in here</p>
            <p className="mt-1 max-w-xs text-sm text-muted">Record the first clip, then invite friends — their videos will appear here as they upload.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {recordings.map((r: Recording) => (
              <li key={r.id} className="card animate-rise overflow-hidden">
                <video src={r.url} poster={`${r.url}#t=1`} controls playsInline preload="metadata" className="aspect-[9/16] w-full bg-plum-800 object-cover" />
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0 text-xs text-muted">
                    <p className="font-bold text-cream">{formatDuration(r.durationSec)} · {formatBytes(r.size)}</p>
                    <p>{timeAgo(r.createdAt)}</p>
                  </div>
                  <a href={r.downloadUrl} download aria-label="Download clip" className="grid size-10 shrink-0 place-items-center rounded-full bg-cream/10 text-lg hover:bg-cream/20">↓</a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CrewPosterGallery recordings={recordings} roomName={room.name} />

      <footer className="mt-8 rounded-2xl bg-plum-800/60 p-4 text-xs leading-relaxed text-muted">
        <div className="mb-2 flex items-center justify-between font-bold text-cream/90">
          <span>Room storage</span>
          <span>{formatBytes(usage.bytes)} of {formatBytes(usage.maxBytes)} · {usage.clips}/{usage.maxClips} clips</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-cream/10">
          <div className={`h-full rounded-full ${pct > 85 ? "bg-coral" : "bg-lilac"}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-3">
          Rooms are temporary and are deleted automatically {formatRemaining(remaining).replace(" left", "")} from now. Clips can be up to {formatDuration(limits.maxClipSeconds)} / {Math.round(limits.maxClipBytes / 1048576)} MB each. Anyone with this link can view and add clips.
        </p>
      </footer>

      {sharing && <ShareSheet roomId={room.id} roomName={room.name} onClose={() => setSharing(false)} />}
      {recording && (
        <Recorder
          maxSeconds={limits.maxClipSeconds}
          maxBytes={limits.maxClipBytes}
          onClose={() => setRecording(false)}
          onDone={(r) => {
            setRecording(false);
            void queue.enqueue(r.blob, r.mime, r.durationSec);
          }}
        />
      )}
    </main>
  );
}

function SaveLink({ blob, mime }: { blob: Blob; mime: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u); // eslint-disable-line react-hooks/set-state-in-effect -- object URL lifecycle
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return (
    <a href={url ?? undefined} download={`room-clip.${mime.includes("mp4") ? "mp4" : "webm"}`} className="btn btn-ghost !min-h-10 flex-1 text-sm">
      Save
    </a>
  );
}

function Unavailable({ kind }: { kind: Gone }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-6 text-center">
      <div>
        <Mark size={96} className="mx-auto" />
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight">
          {kind === "expired" ? "This room has expired" : "Room not found"}
        </h1>
        <p className="mt-2 text-muted">
          {kind === "expired"
            ? "Rooms are temporary, and this one and its videos have been deleted."
            : "Check the link, or ask your friend to send it again."}
        </p>
        <Link href="/" className="btn btn-primary mt-8 w-full text-lg">Create a new room</Link>
      </div>
    </main>
  );
}
