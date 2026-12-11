/**
 * Poster exporter — canvas + MediaRecorder for combined banner video,
 * html-to-image fallback for single-frame PNG.
 *
 * CORS: all <video> must use crossOrigin="anonymous" and R2 must serve
 * Access-Control-Allow-Origin for the app origin (configured in R2 CORS).
 */

export type PosterCard = {
  videoUrl: string;
  frameUrl: string;
  name: string;
};

export type PosterTheme = "xmas" | "nye";

export const THEME_ASSETS: Record<
  PosterTheme,
  { background: string; frames: string[]; title: string; footer: string }
> = {
  xmas: {
    background: "/templates/Chi_Banner.webp",
    frames: [
      "/templates/Chi_Host-optimized.webp",
      "/templates/Chi_Party_Starter-optimized.webp",
      "/templates/Chi_Dj-optimized.webp",
      "/templates/Chi_Vip_Guest-optimized.webp",
    ],
    title: "XMAS CREW",
    footer: "HOLIDAY EDITION · 2026",
  },
  nye: {
    background: "/templates/Nye_Banner.webp",
    frames: [
      "/templates/Nye_Host-optimized.webp",
      "/templates/Nye_Starter-optimized.webp",
      "/templates/Nye_Dj-optimized.webp",
      "/templates/Nye_Prime-optimized.webp",
    ],
    title: "NYE CREW",
    footer: "MIDNIGHT EDITION · 2027",
  },
};

export const ROLE_LABELS = ["HOST", "STARTER", "DJ", "VIP"] as const;

const W = 1080;
const H = 1920;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function loadVideo(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    // Not muted: audio is captured via Web Audio API into the recording stream.
    // Volume kept at 0 so nothing plays aloud during export; captureMediaStream still gets audio.
    v.muted = false;
    v.volume = 0;
    v.loop = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadedmetadata = () => resolve(v);
    v.onerror = () => reject(new Error(`Failed to load video ${src}`));
    v.src = src;
  });
}

/**
 * Card slot rects inside the 1080x1920 canvas, respecting header/footer safe zones:
 * header ~ top 18%, footer ~ bottom 14% → grid lives in [18%, 86%] vertically.
 * 2x2 grid with small gaps.
 */
function cardRects(count: number): { x: number; y: number; w: number; h: number }[] {
  const marginX = 72;
  const gap = 28;
  const top = Math.round(H * 0.18);
  const bottom = Math.round(H * 0.86);
  const availH = bottom - top;
  const availW = W - marginX * 2;

  if (count <= 1) {
    const w = availW * 0.62;
    const h = availH * 0.72;
    return [{ x: Math.round((W - w) / 2), y: top + Math.round((availH - h) / 2), w: Math.round(w), h: Math.round(h) }];
  }
  if (count === 2) {
    const w = Math.round((availW - gap) / 2);
    const h = Math.round(availH * 0.68);
    const y = top + Math.round((availH - h) / 2);
    return [
      { x: marginX, y, w, h },
      { x: marginX + w + gap, y, w, h },
    ];
  }
  const w = Math.round((availW - gap) / 2);
  const h = Math.round((availH - gap) / 2);
  return [
    { x: marginX, y: top, w, h },
    { x: marginX + w + gap, y: top, w, h },
    { x: marginX, y: top + h + gap, w, h },
    { x: marginX + w + gap, y: top + h + gap, w, h },
  ];
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  media: HTMLVideoElement | HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const mw = (media as HTMLVideoElement).videoWidth || (media as HTMLImageElement).naturalWidth || w;
  const mh = (media as HTMLVideoElement).videoHeight || (media as HTMLImageElement).naturalHeight || h;
  if (!mw || !mh) return;
  const scale = Math.max(w / mw, h / mh);
  const dw = mw * scale;
  const dh = mh * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(media as CanvasImageSource, dx, dy, dw, dh);
  ctx.restore();
}

/**
 * Render one static poster frame to PNG blob (1080x1920).
 * Videos are drawn at their current frame.
 */
export async function exportPosterImage(
  theme: PosterTheme,
  cards: PosterCard[],
): Promise<Blob> {
  const assets = THEME_ASSETS[theme];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  const bg = await loadImage(assets.background).catch(() => null);
  if (bg) {
    drawCover(ctx, bg, 0, 0, W, H);
  } else {
    ctx.fillStyle = theme === "xmas" ? "#1a0f1e" : "#0b0b18";
    ctx.fillRect(0, 0, W, H);
  }

  const rects = cardRects(Math.min(cards.length, 4));
  await Promise.all(
    cards.slice(0, 4).map(async (card, i) => {
      const rect = rects[i];
      if (!rect) return;
      const [video] = await Promise.all([loadVideo(card.videoUrl).catch(() => null)]);
      if (video) {
        // Seek to a representative frame for the still
        try {
          video.currentTime = Math.min(1, (video.duration || 2) / 4);
        } catch {
          /* ignore */
        }
        await new Promise((r) => setTimeout(r, 120));
        drawCover(ctx, video, rect.x, rect.y, rect.w, rect.h);
      }
      const frame = await loadImage(card.frameUrl).catch(() => null);
      if (frame) ctx.drawImage(frame, rect.x, rect.y, rect.w, rect.h);
    }),
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Export failed"))), "image/png");
  });
}

/**
 * Record a looping 9:16 poster video via canvas.captureStream + MediaRecorder.
 * Duration = longest source clip (min 10s, max 60s). Shorter clips loop.
 * Audio from all clips is mixed via Web Audio API into the recording.
 */
export async function exportPosterVideo(
  theme: PosterTheme,
  cards: PosterCard[],
  onProgress?: (frac: number) => void,
): Promise<{ blob: Blob; ext: "webm" | "mp4" }> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Video recording is not supported in this browser. Use Save Poster Image instead.");
  }

  const assets = THEME_ASSETS[theme];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  const bg = await loadImage(assets.background).catch(() => null);
  const rects = cardRects(Math.min(cards.length, 4));

  const videos: (HTMLVideoElement | null)[] = [];
  const frames: (HTMLImageElement | null)[] = [];
  for (let i = 0; i < Math.min(cards.length, 4); i++) {
    const card = cards[i];
    const [v, f] = await Promise.all([
      loadVideo(card.videoUrl).catch(() => null),
      loadImage(card.frameUrl).catch(() => null),
    ]);
    videos.push(v);
    frames.push(f);
    if (v) {
      v.play().catch(() => {});
    }
  }

  // Full duration = longest clip (loop shorter ones), clamped 10s–60s
  const longestSec = videos.reduce(
    (max, v) => (v && Number.isFinite(v.duration) ? Math.max(max, v.duration) : max),
    0,
  );
  const durationMs = Math.round(Math.min(60, Math.max(10, longestSec)) * 1000);

  const mimeCandidates = [
    "video/mp4;codecs=avc1,mp4a",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const mime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  const ext: "webm" | "mp4" = mime.includes("mp4") ? "mp4" : "webm";

  const stream = canvas.captureStream(30);

  // --- Mix clip audio into the recording via Web Audio API ---
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      audioCtx = new AC();
      audioDest = audioCtx.createMediaStreamDestination();
      const withAudio = videos.filter(Boolean) as HTMLVideoElement[];
      // Balance: each track at 1/sqrt(n) so 4 clips don't clip/distort
      const gainVal = withAudio.length > 0 ? 1 / Math.sqrt(withAudio.length) : 1;
      for (const v of withAudio) {
        try {
          const srcNode = audioCtx.createMediaElementSource(v);
          const gain = audioCtx.createGain();
          gain.gain.value = gainVal;
          srcNode.connect(gain).connect(audioDest);
        } catch {
          /* element already captured or CORS — skip its audio */
        }
      }
      if (audioDest) {
        for (const track of audioDest.stream.getAudioTracks()) {
          stream.addTrack(track);
        }
      }
      if (audioCtx.state === "suspended") await audioCtx.resume().catch(() => {});
    }
  } catch {
    /* audio mixing unavailable — video-only recording */
  }

  const recorder = new MediaRecorder(stream, {
    ...(mime ? { mimeType: mime } : {}),
    videoBitsPerSecond: 3_000_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const startedAt = performance.now();
  let raf = 0;

  const draw = () => {
    if (bg) {
      drawCover(ctx, bg, 0, 0, W, H);
    } else {
      ctx.fillStyle = theme === "xmas" ? "#1a0f1e" : "#0b0b18";
      ctx.fillRect(0, 0, W, H);
    }
    rects.forEach((rect, i) => {
      const v = videos[i];
      if (v && v.readyState >= 2) drawCover(ctx, v, rect.x, rect.y, rect.w, rect.h);
      const f = frames[i];
      if (f) ctx.drawImage(f, rect.x, rect.y, rect.w, rect.h);
    });
    const frac = Math.min(1, (performance.now() - startedAt) / durationMs);
    onProgress?.(frac);
    if (frac < 1) raf = requestAnimationFrame(draw);
  };

  const cleanup = () => {
    videos.forEach((v) => v?.pause());
    audioDest?.disconnect();
    void audioCtx?.close().catch(() => {});
  };

  return new Promise((resolve, reject) => {
    recorder.onerror = () => {
      cancelAnimationFrame(raf);
      cleanup();
      reject(new Error("Recording failed"));
    };
    recorder.onstop = () => {
      cancelAnimationFrame(raf);
      cleanup();
      resolve({ blob: new Blob(chunks, { type: mime || "video/webm" }), ext });
    };
    draw();
    recorder.start(250);
    setTimeout(() => recorder.state !== "inactive" && recorder.stop(), durationMs);
  });
}

/**
 * Fallback: capture the live poster DOM node as PNG via html-to-image.
 * Useful when canvas video capture is blocked (tainted) — videos render as poster frames.
 */
export async function exportPosterFromDom(node: HTMLElement): Promise<Blob> {
  const { toPng } = await import("html-to-image");
  const dataUrl = await toPng(node, {
    width: 1080,
    height: 1920,
    style: { transform: "scale(1)", transformOrigin: "top left" },
    cacheBust: true,
  });
  const res = await fetch(dataUrl);
  return res.blob();
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
