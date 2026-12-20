// Generates PNG app icons from scripts/icon.svg (original artwork).
import sharp from "sharp";
import fs from "node:fs";
const svg = fs.readFileSync(new URL("./icon.svg", import.meta.url));
const out = new URL("../public/icons/", import.meta.url);
fs.mkdirSync(out, { recursive: true });
const sizes = { "icon-192.png": 192, "icon-512.png": 512, "apple-touch-icon.png": 180, "maskable-512.png": 512, "favicon-32.png": 32 };
for (const [name, size] of Object.entries(sizes)) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(new URL(name, out).pathname);
}
fs.copyFileSync(new URL("./icon.svg", import.meta.url), new URL("icon.svg", out));
console.log("icons written");
