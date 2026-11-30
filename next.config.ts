import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: ["playwright"],
  poweredByHeader: false,
  // Videos go through the auth middleware; its default 10 MB cap truncated uploads.
  experimental: { middlewareClientMaxBodySize: "300mb" },
};
export default config;
