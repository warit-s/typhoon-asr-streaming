import type { NextConfig } from "next";

// GitHub Pages serves project sites under /<repo-name>; the deploy workflow
// passes that prefix via PAGES_BASE_PATH (unset for local dev = root path).
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  // every route is a folder with an index.html, so /edge and /edge/ both work
  // on any static host (GitHub Pages, a plain file server)
  trailingSlash: true,
  // Static export cannot use the default next/image optimization loader.
  images: { unoptimized: true },
  // basePath is NOT applied automatically to next/image src or runtime asset
  // URLs (audio clips) — expose it to the client for lib/asset.ts.
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
