import path from "node:path";
import type { NextConfig } from "next";

// NEXT_PUBLIC_SERVER_URL is read directly in hooks/useGameConnection.ts.
// Set it in .env.local (local dev) or in your hosting provider's settings.

const mediapipeStub = "./lib/mediapipe-pose-stub.ts";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // See lib/mediapipe-pose-stub.ts.
  turbopack: {
    resolveAlias: { "@mediapipe/pose": mediapipeStub },
  },
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, "@mediapipe/pose": path.resolve(__dirname, mediapipeStub) };
    return config;
  },
};

export default nextConfig;
