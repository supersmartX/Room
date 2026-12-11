const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};

export const LIMITS = {
  ttlHours: num(process.env.ROOM_TTL_HOURS, 48),
  maxClipBytes: num(process.env.ROOM_MAX_CLIP_MB, 100) * 1024 * 1024,
  maxClipSeconds: num(process.env.ROOM_MAX_CLIP_SECONDS, 120),
  maxClips: num(process.env.ROOM_MAX_CLIPS, 30),
  maxRoomBytes: num(process.env.ROOM_MAX_ROOM_MB, 1024) * 1024 * 1024,
} as const;

export type PublicLimits = typeof LIMITS;

export const ROOM_ID_RE = /^[a-z0-9]{10}$/;
export const REC_ID_RE = /^[a-z0-9]{12}$/;
export const ALLOWED_TYPES: Record<string, string> = {
  "video/webm": "webm",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};
