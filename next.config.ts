import type { NextConfig } from "next";

// Static export: the whole app is client-side and can be hosted on any static host.
// Set NEXT_PUBLIC_BASE_PATH (e.g. "/repcraft") when serving from a sub-path such as GitHub Pages.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  basePath: basePath || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
