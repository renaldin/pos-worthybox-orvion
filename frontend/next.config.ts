import type { NextConfig } from "next";

/**
 * Static export untuk shared hosting cPanel TANPA Node.js.
 * Dilarang: API routes, proxy/middleware, SSR, server actions, rewrites, ISR, next/image optimizer.
 * `npm run build` menghasilkan folder `out/` yang tinggal diupload ke public_html.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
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
