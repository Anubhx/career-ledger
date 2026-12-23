import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The landing page is the standalone hero in public/, served at / and at /welcome.
  // These run before app routes, so removing the /welcome rule brings back the old page
  // in app/(marketing)/welcome.
  async rewrites() {
    return {
      beforeFiles: ["/", "/welcome"].map((source) => ({ source, destination: "/landing/index.html" })),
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
