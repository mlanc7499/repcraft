import type { NextConfig } from "next";
import { execSync } from "node:child_process";

// Identifies this build. The app compares it with /version.json on the server to know an update exists.
// scripts/postbuild.mjs works it out the same way.
function buildId() {
  if (process.env.BUILD_ID) return process.env.BUILD_ID;
  try { return execSync("git rev-parse --short=10 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return "dev"; }
}

// Static export: the whole app is client-side and can be hosted on any static host.
// Set NEXT_PUBLIC_BASE_PATH (e.g. "/repcraft") when serving from a sub-path such as GitHub Pages.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  basePath: basePath || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  env: { NEXT_PUBLIC_BUILD_ID: buildId() },
};

export default nextConfig;
