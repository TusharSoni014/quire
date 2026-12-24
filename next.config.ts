import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Both addresses are this computer, but each keeps its own sign-in. That way
  // two people can be tried side by side while developing.
  allowedDevOrigins: ["127.0.0.1"],
  // Nearly every page here is private and per-person, so there is little to
  // prerender. The classic dynamic model is simpler for that.
  cacheComponents: false,
  partialPrefetching: false,
  experimental: {
    // Pages hold no document text, only who is signed in, so going back to one
    // doesn't need the server. The data has its own rules in document-cache.ts.
    staleTimes: { dynamic: 300 },
  },
  // Loaded from node_modules at runtime instead of being bundled.
  serverExternalPackages: ["happy-dom", "mammoth", "pg"],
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
