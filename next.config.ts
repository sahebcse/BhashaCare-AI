import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Docker: self-contained standalone server (plan.md §1, §4-Phase 4) */
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
