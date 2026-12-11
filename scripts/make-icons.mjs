// Generates PNG icons + OG image from the supplied brand SVG/PNG. Run: npm run icons
import sharp from "sharp";
import { readFileSync, copyFileSync } from "node:fs";

const mark = readFileSync("public/brand/room-mark.svg");
const BG = "#0E0813";

const markPng = (size) => sharp(mark, { density: 400 }).resize(size, size).png().toBuffer();

async function icon(file, size, markRatio, rounded = false) {
  const m = await markPng(Math.round(size * markRatio));
  let img = sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: m, gravity: "center" }]);
  const buf = await img.png().toBuffer();
  if (!rounded) return sharp(buf).toFile(file);
  const r = Math.round(size * 0.22);
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}"/></svg>`);
  return sharp(buf).composite([{ input: mask, blend: "dest-in" }]).png().toFile(file);
}

await icon("public/icons/icon-192.png", 192, 0.66, true);
await icon("public/icons/icon-512.png", 512, 0.66, true);
await icon("public/icons/maskable-512.png", 512, 0.5); // full-bleed, mark inside the 80% safe zone
await icon("app/apple-icon.png", 180, 0.66); // iOS applies its own rounding
await icon("app/icon.png", 512, 0.66, true);

// Social preview from the supplied hero artwork
await sharp("public/brand/Playful_Gradient_Room_Logo.png")
  .resize(1200, 630, { fit: "cover", position: "centre" })
  .jpeg({ quality: 82 })
  .toFile("public/og.jpg");
copyFileSync("app/icon.png", "public/icons/favicon.png");
console.log("icons ok");
