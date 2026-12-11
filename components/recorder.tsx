"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/format";

type Facing = "user" | "environment";
type Result = { blob: Blob; mime: string; durationSec: number };
type Phase =
  | { kind: "starting" }
  | { kind: "ready" }
  | { kind: "recording" }
  | { kind: "review"; result: Result; url: string }
  | { kind: "error"; title: string; text: string; fallback: boolean };

const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1,mp4a",
  "video/mp4",
];

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

const baseType = (m: string) => m.split(";")[0].trim().toLowerCase();
const extOf = (m: string) => (baseType(m).includes("mp4") ? "mp4" : baseType(m).includes("quicktime") ? "mov" : "webm");

function describeError(e: unknown): Phase {
  const name = (e as DOMException)?.name;
  if (!window.isSecureContext)
    return { kind: "error", title: "Secure connection needed", text: "Camera access only works over HTTPS.", fallback: true };
  if (name === "NotAllowedError" || name === "SecurityError")
    return { kind: "error", title: "Camera & mic are blocked", text: "Allow camera and microphone for this site in your browser settings, then try again.", fallback: true };
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return { kind: "error", title: "No camera found", text: "We couldn't find a camera or microphone on this device.", fallback: true };
  if (name === "NotReadableError" || name === "AbortError")
    return { kind: "error", title: "Camera is busy", text: "Another app may be using your camera. Close it and try again.", fallback: true };
  return { kind: "error", title: "Couldn't start the camera", text: "Something went wrong opening the camera.", fallback: true };
}

export function Recorder({
  maxSeconds,
  maxBytes,
  onDone,
  onClose,
}: {
  maxSeconds: number;
  maxBytes: number;
  onDone: (r: Result) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "starting" });
  const [facing, setFacing] = useState<Facing>("user");
  const [elapsed, setElapsed] = useState(0);
  const [canFlip, setCanFlip] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const lockRef = useRef<WakeLockSentinel | null>(null);
  const startedAt = useRef(0);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const startCamera = useCallback(
    async (f: Facing) => {
      stopStream();
      setPhase({ kind: "starting" });
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        setPhase({ kind: "error", title: "Recording isn't supported here", text: "This browser can't record video directly. You can still use your phone's camera app.", fallback: true });
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: f }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (!videoRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
        setPhase({ kind: "ready" });
        navigator.mediaDevices.enumerateDevices().then((d) => setCanFlip(d.filter((x) => x.kind === "videoinput").length > 1)).catch(() => {});
      } catch (e) {
        setPhase(describeError(e));
      }
    },
    [stopStream],
  );

  useEffect(() => {
    void startCamera("user"); // eslint-disable-line react-hooks/set-state-in-effect -- requesting permission on open is the intent
    return () => {
      stopStream();
      if (timerRef.current) clearInterval(timerRef.current);
      lockRef.current?.release().catch(() => {});
      const r = recRef.current;
      if (r && r.state !== "inactive") {
        r.onstop = null;
        r.stop();
      }
    };
  }, [startCamera, stopStream]);

  // Revoke the preview URL when leaving review.
  useEffect(() => {
    if (phase.kind !== "review") return;
    const u = phase.url;
    return () => URL.revokeObjectURL(u);
  }, [phase]);

  function start() {
    const stream = streamRef.current;
    if (!stream) return;
    const mime = pickMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 });
    } catch {
      setPhase({ kind: "error", title: "Couldn't start recording", text: "This browser rejected the recording format.", fallback: true });
      return;
    }
    const chunks: Blob[] = [];
    let bytes = 0;
    rec.ondataavailable = (e) => {
      if (!e.data.size) return;
      chunks.push(e.data);
      bytes += e.data.size;
      if (bytes > maxBytes * 0.95 && rec.state === "recording") rec.stop();
    };
    rec.onerror = () => setPhase({ kind: "error", title: "Recording stopped", text: "Something interrupted the recording.", fallback: false });
    rec.onstop = () => {
      if (timerRef.current) clearInterval(timerRef.current);
      lockRef.current?.release().catch(() => {});
      const type = rec.mimeType || mime || "video/webm";
      const blob = new Blob(chunks, { type });
      if (!blob.size) {
        setPhase({ kind: "error", title: "Nothing was recorded", text: "The recording came out empty. Please try again.", fallback: true });
        return;
      }
      // Probe actual duration from blob metadata (WebM headers can be inaccurate)
      const url = URL.createObjectURL(blob);
      const probe = document.createElement("video");
      probe.preload = "metadata";
      probe.onloadedmetadata = () => {
        const actualDuration = Number.isFinite(probe.duration) ? probe.duration : Math.min(maxSeconds, (Date.now() - startedAt.current) / 1000);
        const durationSec = Math.min(maxSeconds, actualDuration);
        setPhase({ kind: "review", result: { blob, mime: type, durationSec }, url });
      };
      probe.onerror = () => {
        const durationSec = Math.min(maxSeconds, (Date.now() - startedAt.current) / 1000);
        setPhase({ kind: "review", result: { blob, mime: type, durationSec }, url });
      };
      probe.src = url;
    };
    recRef.current = rec;
    startedAt.current = Date.now();
    setElapsed(0);
    rec.start(1000);
    setPhase({ kind: "recording" });
    navigator.wakeLock?.request("screen").then((l) => (lockRef.current = l)).catch(() => {});
    timerRef.current = window.setInterval(() => {
      const s = (Date.now() - startedAt.current) / 1000;
      setElapsed(s);
      if (s >= maxSeconds && rec.state === "recording") rec.stop();
    }, 250);
  }

  const stop = () => recRef.current?.state === "recording" && recRef.current.stop();

  function retake() {
    setPhase({ kind: "starting" });
    void startCamera(facing);
  }

  function flip() {
    const next: Facing = facing === "user" ? "environment" : "user";
    setFacing(next);
    void startCamera(next);
  }

  function close() {
    if (phaseRef.current.kind === "recording") {
      const r = recRef.current;
      if (r) r.onstop = null;
      r?.stop();
    }
    onClose();
  }

  // Fallback: capture with the native camera app / pick a file.
  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const type = baseType(file.type);
    if (!["video/webm", "video/mp4", "video/quicktime"].includes(type)) return setFileError("That file type isn't supported. Use MP4, MOV or WebM.");
    if (file.size > maxBytes) return setFileError(`That video is too large (limit ${Math.round(maxBytes / 1048576)} MB).`);
    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      const d = Number.isFinite(probe.duration) ? probe.duration : 0;
      if (d > maxSeconds + 1) {
        URL.revokeObjectURL(url);
        return setFileError(`That video is too long (limit ${maxSeconds} seconds).`);
      }
      stopStream();
      setFileError(null);
      setPhase({ kind: "review", result: { blob: file, mime: type, durationSec: d }, url });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setFileError("We couldn't read that video.");
    };
    probe.src = url;
  }

  const live = phase.kind === "ready" || phase.kind === "recording" || phase.kind === "starting";
  const recording = phase.kind === "recording";

  return (
    <div role="dialog" aria-modal="true" aria-label="Record a video" className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`absolute inset-0 size-full object-cover ${facing === "user" ? "-scale-x-100" : ""} ${live ? "" : "hidden"}`}
        />
        {phase.kind === "starting" && (
          <div className="absolute inset-0 grid place-items-center text-sm text-muted">Starting camera…</div>
        )}
        {phase.kind === "review" && (
          <video key={phase.url} src={phase.url} controls playsInline autoPlay loop className="absolute inset-0 size-full bg-black object-contain" />
        )}
        {phase.kind === "error" && (
          <div className="absolute inset-0 grid place-items-center p-8 text-center">
            <div className="max-w-xs">
              <h2 className="text-2xl font-extrabold tracking-tight">{phase.title}</h2>
              <p className="mt-2 text-muted">{phase.text}</p>
              <div className="mt-6 flex flex-col gap-3">
                <button onClick={() => startCamera(facing)} className="btn btn-primary">Try again</button>
                {phase.fallback && (
                  <label className="btn btn-ghost cursor-pointer">
                    Use phone camera / pick a video
                    <input type="file" accept="video/*" capture="environment" className="sr-only" onChange={onFile} />
                  </label>
                )}
              </div>
            </div>
          </div>
        )}

        {/* top bar */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))]">
          <button onClick={close} aria-label="Close camera" className="grid size-11 place-items-center rounded-full bg-black/40 text-xl backdrop-blur">✕</button>
          {(recording || (phase.kind === "ready" && elapsed === 0)) && (
            <div className="flex items-center gap-2 rounded-full bg-black/45 px-4 py-2 text-sm font-bold tabular-nums backdrop-blur">
              <span className={`size-2.5 rounded-full ${recording ? "animate-pulse-rec bg-coral" : "bg-lime"}`} />
              {recording ? `${formatDuration(elapsed)} / ${formatDuration(maxSeconds)}` : "Ready"}
            </div>
          )}
          {phase.kind === "review" && <div className="rounded-full bg-black/45 px-4 py-2 text-sm font-bold backdrop-blur">{formatDuration(phase.result.durationSec)}</div>}
          {canFlip && (phase.kind === "ready") ? (
            <button onClick={flip} aria-label="Switch camera" className="grid size-11 place-items-center rounded-full bg-black/40 text-xl backdrop-blur">⟲</button>
          ) : <span className="size-11" />}
        </div>
        {recording && (
          <div className="absolute inset-x-0 top-0 h-1 bg-cream/15">
            <div className="h-full bg-coral transition-[width] duration-200" style={{ width: `${Math.min(100, (elapsed / maxSeconds) * 100)}%` }} />
          </div>
        )}
      </div>

      {/* controls */}
      <div className="bg-plum-950 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5">
        {fileError && <p role="alert" className="mb-3 text-center text-sm text-coral">{fileError}</p>}
        {(phase.kind === "ready" || phase.kind === "starting" || recording) && (
          <div className="flex items-center justify-center">
            <button
              onClick={recording ? stop : start}
              disabled={phase.kind === "starting"}
              aria-label={recording ? "Stop recording" : "Start recording"}
              className="grid size-20 place-items-center rounded-full border-4 border-cream transition-transform active:scale-95 disabled:opacity-40"
            >
              <span className={`block bg-coral transition-all ${recording ? "size-8 rounded-lg" : "size-14 rounded-full"}`} />
            </button>
          </div>
        )}
        {phase.kind === "review" && (
          <div className="space-y-3">
            <button onClick={() => onDone(phase.result)} className="btn btn-primary w-full text-lg">Add to room</button>
            <div className="grid grid-cols-2 gap-3">
              <button onClick={retake} className="btn btn-ghost">Retake</button>
              <a href={phase.url} download={`room-clip.${extOf(phase.result.mime)}`} className="btn btn-ghost">Download</a>
            </div>
          </div>
        )}
        {live && !recording && phase.kind !== "starting" && (
          <p className="mt-3 text-center text-xs text-muted">Up to {formatDuration(maxSeconds)} per clip</p>
        )}
      </div>
    </div>
  );
}
