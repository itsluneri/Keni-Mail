import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Plain files in out/, served by Cloudflare (see wrangler.jsonc)
  output: "export",
  images: { unoptimized: true },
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
