import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

initOpenNextCloudflareForDev();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Dynamic runtime: D1 + `/uploads` API routes require a server (OpenNext on
  // Cloudflare Workers, or `next dev`/`next start` locally).
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
