import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local testing of several studios at once (tf.localhost, 127.0.0.1): dev only.
  allowedDevOrigins: ["127.0.0.1", "*.localhost"],
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Every signed-in page depends on the viewer's session, so navigations are
    // expected to wait on the server. Only validate segments that opt in.
    instantInsights: { validationLevel: "manual-warning" },
    // Script files (PDF, Word, text) up to 4 MB go to a server action to be read; Vercel takes
    // request bodies up to 4.5 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
    // Builds compile from scratch: with the cache Vercel restores between builds, a build
    // shipped the previous version of globals.css next to the new pages (2026-10-22).
    turbopackFileSystemCacheForBuild: false,
  },
  // Pages open inside the desktop's windows (same-origin iframes); no other site may frame them.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      // The Director's on-device models (about 30 MB): a phone downloads them once, not at every
      // shoot.
      {
        source: "/vendor/mediapipe/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }],
      },
    ];
  },
  // The script file readers are Node libraries; pdf.js loads parts of itself at run time.
  serverExternalPackages: ["unpdf", "mammoth", "word-extractor"],
  // Read from disk at run time: the agents' skills (@/lib/skills, shared with the edit engine),
  // the fonts of the script PDFs (@/lib/script-pdf) and the covers of the starter Library
  // (@/lib/agency-starter, used from Settings > Agencies).
  outputFileTracingIncludes: {
    "/*": ["./engine/skills/**/SKILL.md"],
    "/scripts/*/pdf": ["./src/assets/fonts/*.ttf"],
    "/account/agencies": ["./src/assets/library-starter/*.jpg"],
    "/franchises/new": ["./src/assets/library-starter/*.jpg"],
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
