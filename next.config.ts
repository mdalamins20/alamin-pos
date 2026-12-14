import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable static export for production builds (Firebase Hosting `out/`),
  // while keeping smooth SPA dev routing during `next dev`.
  output: process.env.NODE_ENV === "production" ? "export" : undefined,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
