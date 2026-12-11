export type Room = { id: string; name: string; createdAt: number; expiresAt: number };

export type RecordingMeta = {
  id: string;
  ext: string;
  contentType: string;
  size: number;
  durationSec: number;
  createdAt: number;
};

export type Recording = RecordingMeta & { url: string; downloadUrl: string };

export type Usage = { bytes: number; clips: number; maxBytes: number; maxClips: number };

export type RoomResponse = {
  room: Room;
  recordings: Recording[];
  usage: Usage;
  limits: { maxClipBytes: number; maxClipSeconds: number };
};
