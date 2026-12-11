"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type FramedVideoCardProps = {
  videoUrl: string;
  frameUrl: string;
  participantName: string;
  roleLabel?: string;
  className?: string;
  onDownload?: () => void;
  downloading?: boolean;
};

export function FramedVideoCard({
  videoUrl,
  frameUrl,
  participantName,
  roleLabel,
  className,
  onDownload,
  downloading,
}: FramedVideoCardProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  return (
    <>
      <div className={cn("relative w-full overflow-hidden rounded-2xl", className)}>
        {/* Video layer — bounded to inner window, object-cover prevents distortion/bleed */}
        <div className="absolute inset-[12%] overflow-hidden rounded-xl">
          <video
            src={videoUrl}
            autoPlay
            loop
            muted
            playsInline
            crossOrigin="anonymous"
            preload="metadata"
            className="size-full object-cover"
          />
        </div>

        {/* Transparent frame overlay — pointer-events-none so video controls remain accessible */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={frameUrl}
          alt=""
          aria-hidden
          className="relative z-10 size-full pointer-events-none select-none"
          draggable={false}
        />

        {/* Name badge */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-between p-2.5 bg-gradient-to-t from-black/60 to-transparent pointer-events-none">
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-cream drop-shadow">{participantName}</p>
            {roleLabel && <p className="truncate text-[10px] font-bold uppercase tracking-wider text-cream/70">{roleLabel}</p>}
          </div>
          <div className="flex gap-1.5 pointer-events-auto">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setLightboxOpen(true);
              }}
              className="grid size-8 place-items-center rounded-full bg-black/50 text-cream backdrop-blur hover:bg-black/70"
              aria-label={`View ${participantName} fullscreen`}
            >
              ⛶
            </button>
            {onDownload && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDownload();
                }}
                disabled={downloading}
                className="grid size-8 place-items-center rounded-full bg-black/50 text-cream backdrop-blur hover:bg-black/70 disabled:opacity-50"
                aria-label={`Download ${participantName} clip`}
              >
                {downloading ? "…" : "↓"}
              </button>
            )}
          </div>
        </div>

        {/* Click area toggles lightbox */}
        <button
          className="absolute inset-0 z-10"
          onClick={() => setLightboxOpen(true)}
          aria-label={`Open ${participantName} video`}
        />
      </div>

      {/* Fullscreen lightbox with audio */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label={`${participantName} video`}
          onClick={() => setLightboxOpen(false)}
        >
          <div className="flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
            <div className="min-w-0">
              <p className="truncate font-extrabold text-cream">{participantName}</p>
              {roleLabel && <p className="text-xs text-muted">{roleLabel}</p>}
            </div>
            <button
              onClick={() => setLightboxOpen(false)}
              className="grid size-11 place-items-center rounded-full bg-white/10 text-cream text-xl"
              aria-label="Close video"
            >
              ✕
            </button>
          </div>
          <div className="relative flex-1 min-h-0" onClick={(e) => e.stopPropagation()}>
            <video
              src={videoUrl}
              autoPlay
              loop
              controls
              playsInline
              crossOrigin="anonymous"
              className="absolute inset-0 size-full object-contain bg-black"
            />
          </div>
          <p className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-xs text-muted">
            Tap outside to close · Audio on
          </p>
        </div>
      )}
    </>
  );
}
