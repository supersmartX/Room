# ROOM — Everyone captures. ROOM creates.

Mobile-first PWA: create a room, share a link/QR, friends record on their own phones, and every clip lands in one shared gallery. No accounts, no payment. Rooms expire automatically.

## Run locally
```bash
npm install
npm run dev          # http://localhost:3000  (camera needs HTTPS or localhost)
```
With no S3 settings, clips are stored on local disk in `.data/`.

## Deploy (pick one)

**A. Vercel / any serverless host + Cloudflare R2 (recommended)**
1. Create an R2 (or S3) bucket. Add a **CORS rule**: origins = your domain, methods `PUT, GET, HEAD`, allowed headers `Content-Type`.
2. Add a lifecycle rule to delete objects older than 3 days (safety net on top of the built-in cleanup).
3. Set env vars from `.env.example` (`S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `CRON_SECRET`). `vercel.json` schedules the daily cleanup.
4. Deploy. Videos upload straight from the phone to the bucket via presigned URLs.

**B. Docker / VPS (single host)**
```bash
docker build -t room . && docker run -p 3000:3000 -v room-data:/data -e CRON_SECRET=xyz room
```
Put it behind HTTPS (Caddy/nginx) — browsers only allow camera over HTTPS. Call `GET /api/cron/cleanup` daily with `Authorization: Bearer $CRON_SECRET`.

> Do **not** use the disk driver on serverless hosts — the filesystem isn't persistent. `GET /api/health` shows which driver is active.

## Limits (env-configurable)
48 h room life · 120 s / 100 MB per clip · 30 clips and 1 GB per room · 20 rooms/hour/IP.

## How it works
- Room + clip metadata are small JSON objects in the bucket (no database). Room IDs are 10 random chars; the link is the access key.
- Recording: `getUserMedia` + `MediaRecorder` (WebM, or MP4 on Safari). Unsupported/blocked → falls back to the phone's native camera picker.
- Clips are saved to IndexedDB first, uploaded with progress, removed locally only after the server verifies size, and retried automatically after offline/failed uploads.
- Service worker: offline page, cached app shell, never caches `/api`.
- `npm run icons` regenerates PNG icons from `public/brand/room-mark.svg`.
