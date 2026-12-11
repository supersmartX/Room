"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { FramedVideoCard } from "./FramedVideoCard";
import {
  THEME_ASSETS,
  ROLE_LABELS,
  exportPosterImage,
  exportPosterVideo,
  exportPosterFromDom,
  triggerDownload,
  type PosterCard,
  type PosterTheme,
} from "@/utils/posterExporter";
import { cn } from "@/lib/utils";

export type CrewPosterGalleryProps = {
  recordings: {
    id: string;
    url: string;
    downloadUrl: string;
    durationSec: number;
    size: number;
    createdAt: number;
  }[];
  roomName: string;
};

function defaultTheme(): PosterTheme {
  const now = new Date();
  // Christmas before Dec 27, NYE from Dec 27 onward
  if (now.getMonth() === 11 && now.getDate() >= 27) return "nye";
  if (now.getMonth() === 0) return "nye"; // early Jan still NYE season
  return "xmas";
}

export function CrewPosterGallery({ recordings, roomName }: CrewPosterGalleryProps) {
  const [theme, setTheme] = useState<PosterTheme>(() => defaultTheme());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"video" | "image" | null>(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const posterRef = useRef<HTMLDivElement>(null);

  const assets = THEME_ASSETS[theme];

  const posterCards: PosterCard[] = useMemo(
    () =>
      recordings.slice(0, 4).map((r, i) => ({
        videoUrl: r.url,
        frameUrl: assets.frames[i] ?? assets.frames[0],
        name: roomName,
      })),
    [recordings, assets.frames, roomName],
  );

  const handleIndividualDownload = useCallback(
    async (recording: (typeof recordings)[number], frameUrl: string) => {
      setDownloadingId(recording.id);
      try {
        // Fetch the raw R2 video and save it (preserves full quality/duration)
        const res = await fetch(recording.downloadUrl || recording.url);
        if (!res.ok) throw new Error("Download failed");
        const blob = await res.blob();
        const ext = recording.url.includes(".mp4") ? "mp4" : "webm";
        triggerDownload(blob, `room-${theme}-clip.${ext}`);
        void frameUrl; // frame used for poster composite; raw clip preserves quality
      } catch {
        // Fallback: open in new tab
        window.open(recording.downloadUrl || recording.url, "_blank");
      } finally {
        setDownloadingId(null);
      }
    },
    [theme],
  );

  const handleExportImage = useCallback(async () => {
    if (exporting) return;
    setExportError(null);
    setExporting("image");
    try {
      let blob: Blob;
      try {
        blob = await exportPosterImage(theme, posterCards);
      } catch {
        if (!posterRef.current) throw new Error("Poster not ready");
        blob = await exportPosterFromDom(posterRef.current);
      }
      triggerDownload(blob, `room-${theme}-poster.png`);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Couldn't export poster image");
    } finally {
      setExporting(null);
    }
  }, [exporting, theme, posterCards]);

  const handleExportVideo = useCallback(async () => {
    if (exporting) return;
    setExportError(null);
    setExportProgress(0);
    setExporting("video");
    try {
      const { blob, ext } = await exportPosterVideo(theme, posterCards, (f) => setExportProgress(f));
      triggerDownload(blob, `room-${theme}-poster.${ext}`);
    } catch (e) {
      setExportError(
        e instanceof Error
          ? e.message
          : "Couldn't record poster video. Try Save Poster Image instead.",
      );
    } finally {
      setExporting(null);
      setExportProgress(0);
    }
  }, [exporting, theme, posterCards]);

  if (recordings.length === 0) return null;

  const gridCols =
    recordings.length <= 1
      ? "grid-cols-1 max-w-[220px]"
      : recordings.length === 2
        ? "grid-cols-2"
        : "grid-cols-2";

  return (
    <section aria-label="Crew poster gallery" className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted">Crew poster</h2>
        {/* Occasion toggle */}
        <div className="flex rounded-full bg-plum-800 p-1" role="tablist" aria-label="Poster theme">
          <button
            role="tab"
            aria-selected={theme === "xmas"}
            onClick={() => setTheme("xmas")}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-bold transition-colors",
              theme === "xmas" ? "bg-coral text-white" : "text-cream/70 hover:text-cream",
            )}
          >
            🎄 Christmas 2026
          </button>
          <button
            role="tab"
            aria-selected={theme === "nye"}
            onClick={() => setTheme("nye")}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-bold transition-colors",
              theme === "nye" ? "bg-coral text-white" : "text-cream/70 hover:text-cream",
            )}
          >
            🎆 NYE 2027
          </button>
        </div>
      </div>

      {/* Poster preview — 9:16, cards strictly in top-[18%]..bottom-[14%] safe zone */}
      <div
        ref={posterRef}
        className="relative mx-auto w-full max-w-[390px] aspect-[9/16] overflow-hidden rounded-3xl bg-plum-800 shadow-2xl"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assets.background}
          alt=""
          aria-hidden
          className="absolute inset-0 size-full object-cover"
          draggable={false}
        />
        {/* Header (kept clear of card grid) */}
        <div className="absolute inset-x-0 top-[4%] z-10 text-center pointer-events-none px-4">
          <p className="text-lg font-black tracking-[0.2em] text-cream drop-shadow-lg">{assets.title}</p>
          <p className="mt-0.5 truncate text-[11px] font-bold uppercase tracking-widest text-cream/80">{roomName}</p>
        </div>
        {/* Card grid — safe center zone only */}
        <div className="absolute inset-x-[6%] top-[18%] bottom-[14%] z-10 flex items-center justify-center">
          <div className={cn("grid w-full gap-2.5", gridCols)}>
            {recordings.slice(0, 4).map((r, i) => (
              <FramedVideoCard
                key={r.id}
                videoUrl={r.url}
                frameUrl={assets.frames[i] ?? assets.frames[0]}
                participantName={roomName}
                roleLabel={ROLE_LABELS[i]}
                onDownload={() => void handleIndividualDownload(r, assets.frames[i] ?? assets.frames[0])}
                downloading={downloadingId === r.id}
              />
            ))}
          </div>
        </div>
        {/* Footer (kept clear of card grid) */}
        <div className="absolute inset-x-0 bottom-[4%] z-10 text-center pointer-events-none px-4">
          <p className="text-[11px] font-black tracking-[0.25em] text-cream/90 drop-shadow">{assets.footer}</p>
        </div>
      </div>

      {exportError && (
        <p role="alert" className="mt-3 rounded-xl bg-coral/15 px-4 py-2.5 text-sm text-coral">
          {exportError}
        </p>
      )}

      {/* Export actions */}
      <div className="mt-4 grid gap-2">
        <button
          onClick={() => void handleExportVideo()}
          disabled={exporting !== null || posterCards.length === 0}
          className="btn btn-primary w-full disabled:opacity-60"
        >
          {exporting === "video"
            ? `Recording poster… ${Math.round(exportProgress * 100)}%`
            : "🎬 Download Full Poster Video"}
        </button>
        {exporting === "video" && (
          <div className="h-1.5 overflow-hidden rounded-full bg-cream/10" aria-hidden>
            <div className="h-full bg-lime transition-[width] duration-200" style={{ width: `${exportProgress * 100}%` }} />
          </div>
        )}
        <button
          onClick={() => void handleExportImage()}
          disabled={exporting !== null || posterCards.length === 0}
          className="btn btn-ghost w-full disabled:opacity-60"
        >
          {exporting === "image" ? "Rendering poster…" : "🖼️ Save Poster Image (.png)"}
        </button>
        <p className="text-center text-[11px] text-muted">
          1080×1920 · Ready for Instagram Stories &amp; WhatsApp Status
        </p>
      </div>
    </section>
  );
}
