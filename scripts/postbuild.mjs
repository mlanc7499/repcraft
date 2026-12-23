// Generates out/sw.js with a precache list of every file in the static export.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";

// Same as buildId() in next.config.ts.
function buildId() {
  if (process.env.BUILD_ID) return process.env.BUILD_ID;
  try { return execSync("git rev-parse --short=10 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return "dev"; }
}

const OUT = path.resolve("out");
if (!fs.existsSync(OUT)) throw new Error("out/ not found – run next build first");
const files = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else files.push(path.relative(OUT, p).split(path.sep).join("/"));
  }
})(OUT);
// version.json is always fetched fresh from the server, never precached.
fs.writeFileSync(path.join(OUT, "version.json"), JSON.stringify({ build: buildId() }));
const precache = files.filter((f) => f !== "sw.js" && f !== "version.json" && !f.endsWith(".map"));
const tpl = fs.readFileSync(path.resolve("scripts/sw-template.js"), "utf8");
const hash = crypto.createHash("sha256").update(tpl);
for (const f of precache.sort()) hash.update(f).update(fs.readFileSync(path.join(OUT, f)));
const version = hash.digest("hex").slice(0, 12);
fs.writeFileSync(path.join(OUT, "sw.js"), tpl.replace("__VERSION__", version).replace("__PRECACHE__", JSON.stringify(precache)));
const bytes = precache.reduce((n, f) => n + fs.statSync(path.join(OUT, f)).size, 0);
console.log(`sw.js: version ${version}, ${precache.length} files, ${(bytes / 1024 / 1024).toFixed(2)} MB precached`);
