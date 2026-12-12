import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Docker: self-contained standalone server (plan.md §1, §4-Phase 4) */
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Instant-navigation validation is dev-only noise for a fully
    // client-rendered app (mic, TTS, localStorage): only validate segments
    // that explicitly opt in, instead of flagging every page by default.
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
