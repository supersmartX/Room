import { AccessToken } from "livekit-server-sdk";
import { fail, json } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    return fail(500, "livekit_not_configured", "LiveKit is not configured on this server.");
  }

  let body: { roomCode?: unknown; participantName?: unknown };
  try {
    body = (await req.json()) as { roomCode?: unknown; participantName?: unknown };
  } catch {
    return fail(400, "bad_request", "Invalid request body.");
  }

  const roomCode = typeof body.roomCode === "string" ? body.roomCode.trim() : "";
  const rawName = typeof body.participantName === "string" ? body.participantName.trim() : "";

  if (!roomCode) {
    return fail(400, "room_code_required", "Room code is required.");
  }

  // Auto-generate guest identity if no name provided (zero-friction UX)
  const participantIdentity = rawName || `Guest-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const participantName = rawName || participantIdentity;

  const at = new AccessToken(apiKey, apiSecret, {
    identity: participantIdentity,
    name: participantName,
  });

  at.addGrant({
    roomJoin: true,
    room: roomCode,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const token = await at.toJwt();

  return json({ token });
}
