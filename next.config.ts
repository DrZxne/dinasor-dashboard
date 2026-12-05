import type { NextConfig } from "next";

// Browser-side protection on every page: no framing, no foreign scripts, no sniffing, HTTPS only.
// Images and videos may come from the platforms' CDNs (https:); scripts, styles and API calls only from here.
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");
const security = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const config: NextConfig = {
  serverExternalPackages: ["playwright"],
  poweredByHeader: false,
  // A second server (design review, demos) can build into its own folder without touching the live .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Videos go through the auth middleware; its default 10 MB cap truncated uploads.
  experimental: { middlewareClientMaxBodySize: "300mb" },
  async headers() {
    return [
      { source: "/:path*", headers: security },
      // Public media (Funnel): a file is only ever shown as itself, never run as a page.
      { source: "/media/:path*", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; img-src 'self'; media-src 'self'; sandbox" }, { key: "Cross-Origin-Resource-Policy", value: "cross-origin" }] },
    ];
  },
};
export default config;
