import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // /welcome is the standalone hero in public/. This runs before the old page in
  // app/(marketing)/welcome, so removing this rule brings that page back.
  async rewrites() {
    return {
      beforeFiles: [{ source: "/welcome", destination: "/landing/index.html" }],
      afterFiles: [],
      fallback: [],
    };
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
