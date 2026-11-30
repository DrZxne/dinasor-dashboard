import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: ["playwright"],
  poweredByHeader: false,
  // A second server (design review, demos) can build into its own folder without touching the live .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Videos go through the auth middleware; its default 10 MB cap truncated uploads.
  experimental: { middlewareClientMaxBodySize: "300mb" },
};
export default config;
