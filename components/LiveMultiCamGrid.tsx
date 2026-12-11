"use client";

import {
  LiveKitRoom,
  RoomAudioRenderer,
  useTracks,
  useLocalParticipant,
  VideoTrack,
} from "@livekit/components-react";
import { Track, VideoPresets, type RoomOptions } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type LiveMultiCamGridProps = {
  roomId: string;
  participantName?: string;
  className?: string;
};

const ROOM_OPTIONS: RoomOptions = {
  publishDefaults: {
    videoEncoding: VideoPresets.h360.encoding,
    videoSimulcastLayers: [VideoPresets.h90, VideoPresets.h180, VideoPresets.h360],
  },
  videoCaptureDefaults: {
    resolution: VideoPresets.h360.resolution,
    frameRate: 15,
  },
  audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true },
  adaptiveStream: true,
  dynacast: true,
};

function gridClass(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-2";
  if (count <= 4) return "grid-cols-2";
  return "grid-cols-3";
}

function ParticipantTile({ trackRef, onExpand }: { trackRef: any; onExpand: (id: string) => void }) {
  const participant = trackRef.participant;
  const identity = participant.identity;
  const name = participant.name || participant.identity;
  const isLocal = trackRef.publication?.isLocal;

  return (
    <div
      className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl bg-plum-800 cursor-pointer group"
      onClick={() => onExpand(identity)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onExpand(identity)}
      aria-label={`View ${name} fullscreen`}
    >
      <VideoTrack
        trackRef={trackRef}
        className="absolute inset-0 size-full object-cover"
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 pt-6">
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-lime animate-pulse" aria-hidden />
          <span className="truncate text-xs font-bold text-cream">{name}</span>
          {isLocal && <span className="text-[10px] font-bold text-lilac">(You)</span>}
        </div>
      </div>
      <div className="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100 bg-black/20 transition-opacity">
        <span className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-cream">Tap to expand</span>
      </div>
    </div>
  );
}

function LiveGrid({ onExpand }: { onExpand: (identity: string) => void }) {
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const cameraTracks = tracks.filter((t) => t.source === Track.Source.Camera);

  if (cameraTracks.length === 0) {
    return (
      <div className="grid place-items-center aspect-[9/16] w-full rounded-2xl bg-plum-800 px-6 text-center">
        <div>
          <div className="mx-auto mb-3 size-12 rounded-full bg-plum-700 grid place-items-center text-2xl">📷</div>
          <p className="text-sm font-bold text-cream">Waiting for cameras…</p>
          <p className="mt-1 text-xs text-muted">Enable your camera to join live</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("grid gap-2", gridClass(cameraTracks.length))}>
      {cameraTracks.map((trackRef) => (
        <ParticipantTile
          key={trackRef.participant.identity}
          trackRef={trackRef}
          onExpand={onExpand}
        />
      ))}
    </div>
  );
}

function FullscreenView({ identity, onClose }: { identity: string; onClose: () => void }) {
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: false });
  const trackRef = tracks.find((t) => t.participant.identity === identity);
  const name = trackRef?.participant.name || trackRef?.participant.identity || identity;

  if (!trackRef) {
    return (
      <div className="fixed inset-0 z-[60] bg-black grid place-items-center p-6 text-center">
        <div>
          <p className="text-cream font-bold">Camera not available</p>
          <button onClick={onClose} className="btn btn-ghost mt-4">Close</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col">
      <div className="relative flex-1 min-h-0">
        <VideoTrack trackRef={trackRef} className="absolute inset-0 size-full object-contain bg-black" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pt-10">
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-lime animate-pulse" aria-hidden />
            <span className="font-bold text-cream">{name}</span>
          </div>
        </div>
      </div>
      <button onClick={onClose} className="btn btn-ghost m-4" aria-label="Close fullscreen">
        ✕ Close
      </button>
    </div>
  );
}

function FlipButton() {
  const { localParticipant } = useLocalParticipant();
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [flipping, setFlipping] = useState(false);

  const flip = useCallback(async () => {
    if (flipping) return;
    setFlipping(true);
    try {
      const next = facingMode === "user" ? "environment" : "user";
      const track = localParticipant.getTrackPublication(Track.Source.Camera)?.track;
      if (track) {
        await track.restartTrack({ facingMode: next });
        setFacingMode(next);
      }
    } catch {
      // Camera flip failed (e.g. only one camera) — ignore silently
    } finally {
      setFlipping(false);
    }
  }, [facingMode, flipping, localParticipant]);

  return (
    <button
      onClick={flip}
      disabled={flipping}
      className="grid size-11 place-items-center rounded-full bg-black/50 text-cream backdrop-blur hover:bg-black/70 disabled:opacity-50"
      aria-label="Flip camera"
    >
      <span className="text-lg" aria-hidden>⟲</span>
    </button>
  );
}

function LiveRoomContent({ roomId, onExpand }: { roomId: string; onExpand: (id: string) => void }) {
  const [fullscreenId, setFullscreenId] = useState<string | null>(null);
  const expandHandler = useCallback((identity: string) => {
    setFullscreenId(identity);
    onExpand(identity);
  }, [onExpand]);

  return (
    <>
      <div className="relative">
        <LiveGrid onExpand={expandHandler} />
        <div className="absolute right-2 top-2">
          <FlipButton />
        </div>
      </div>
      {fullscreenId && (
        <FullscreenView identity={fullscreenId} onClose={() => setFullscreenId(null)} />
      )}
      {/* Silence remote audio to prevent feedback loops in party rooms */}
      <RoomAudioRenderer />
    </>
  );
}

export function LiveMultiCamGrid({ roomId, participantName, className }: LiveMultiCamGridProps) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const serverUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchToken() {
      if (!serverUrl) {
        if (!cancelled) {
          setError("LiveKit URL not configured");
          setConnecting(false);
        }
        return;
      }

      try {
        const res = await fetch("/api/livekit/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roomCode: roomId, participantName }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error((data as { message?: string }).message ?? "Failed to join live room");
        }
        const data = (await res.json()) as { token: string };
        if (!cancelled && mountedRef.current) {
          setToken(data.token);
          setConnecting(false);
        }
      } catch (e) {
        if (!cancelled && mountedRef.current) {
          setError(e instanceof Error ? e.message : "Couldn't connect to live room");
          setConnecting(false);
        }
      }
    }

    void fetchToken();
    return () => {
      cancelled = true;
    };
  }, [roomId, participantName, serverUrl]);

  const handleExpand = useCallback((_identity: string) => {
    // Fullscreen handled inside LiveRoomContent
  }, []);

  if (error) {
    return (
      <div className={cn("rounded-2xl bg-plum-800 p-6 text-center", className)}>
        <p className="text-sm font-bold text-coral">Live unavailable</p>
        <p className="mt-1 text-xs text-muted">{error}</p>
        <p className="mt-2 text-[11px] text-muted/70">You can still record clips below</p>
      </div>
    );
  }

  if (connecting || !token) {
    return (
      <div className={cn("grid place-items-center aspect-[9/16] w-full rounded-2xl bg-plum-800", className)}>
        <div className="text-center px-6">
          <div className="mx-auto mb-3 size-10 animate-spin rounded-full border-2 border-cream/20 border-t-lime" />
          <p className="text-sm font-bold text-cream">Connecting live…</p>
          <p className="mt-1 text-xs text-muted">Joining room {roomId}</p>
        </div>
      </div>
    );
  }

  if (!serverUrl) {
    return (
      <div className={cn("rounded-2xl bg-plum-800 p-6 text-center", className)}>
        <p className="text-sm text-muted">LiveKit URL not configured. Set NEXT_PUBLIC_LIVEKIT_URL.</p>
      </div>
    );
  }

  return (
    <div className={className}>
      <LiveKitRoom
        token={token}
        serverUrl={serverUrl}
        connect={true}
        audio={false}
        video={true}
        connectOptions={{ autoSubscribe: true }}
        options={ROOM_OPTIONS}
        onDisconnected={() => {
          if (mountedRef.current) setError("Disconnected from live room");
        }}
        onError={(e) => {
          if (mountedRef.current) setError(e.message || "Connection error");
        }}
      >
        <LiveRoomContent roomId={roomId} onExpand={handleExpand} />
      </LiveKitRoom>
    </div>
  );
}
