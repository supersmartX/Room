"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

export function ShareSheet({ roomName, roomId, onClose }: { roomName: string; roomId: string; onClose: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [url] = useState(() => `${window.location.origin}/r/${roomId}`);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(url, { margin: 1, width: 520, errorCorrectionLevel: "M", color: { dark: "#0e0813", light: "#f6f1e8" } })
      .then((d) => alive && setQr(d))
      .catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      alive = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [url, onClose]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Invite friends" className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="animate-rise w-full max-w-md rounded-t-[2rem] bg-plum-800 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-[2rem]">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-cream/20 sm:hidden" />
        <h2 className="text-center text-2xl font-extrabold tracking-tight">Invite to {roomName}</h2>
        <p className="mt-1 text-center text-sm text-muted">Friends scan or open the link — no account needed.</p>
        <div className="mx-auto mt-5 aspect-square w-56 overflow-hidden rounded-3xl bg-cream p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr ? <img src={qr} alt={`QR code to join ${roomName}`} className="size-full" /> : <div className="size-full animate-pulse rounded-2xl bg-plum-700/20" />}
        </div>
        <p className="mt-4 break-all rounded-xl bg-plum-950/60 px-4 py-3 text-center text-sm text-lilac">{url}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button onClick={copy} className="btn btn-ghost">{copied ? "Copied ✓" : "Copy link"}</button>
          {canShare ? (
            <button onClick={() => navigator.share({ title: `Join ${roomName} on ROOM`, text: `Join my ROOM and add your videos: ${roomName}`, url }).catch(() => {})} className="btn btn-primary">Share…</button>
          ) : (
            <button onClick={onClose} className="btn btn-primary">Done</button>
          )}
        </div>
        {canShare && <button onClick={onClose} className="mt-3 w-full py-2 text-sm font-bold text-muted">Close</button>}
      </div>
    </div>
  );
}
