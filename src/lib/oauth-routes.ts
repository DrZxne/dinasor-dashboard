import { NextResponse } from "next/server";
import { runtime } from "./runtime";
import type { Platform } from "./repo";

/** OAuth redirect URIs must match the Meta / X app settings exactly, so they always use the private tailnet URL. */
export function callbackUri(platform: "instagram" | "x"): string | null {
  const base = runtime().cfg.privateBaseUrl;
  return base ? `${base}/api/connect/${platform}/callback` : null;
}

/** Back to Settings with a result the page shows as a banner. */
export function backToSettings(req: Request, params: Record<string, string>): NextResponse {
  const base = runtime().cfg.privateBaseUrl ?? new URL(req.url).origin;
  return NextResponse.redirect(`${base}/settings?${new URLSearchParams(params)}`, 303);
}

export const PKCE_COOKIE = "dino_x_pkce";

export const LABELS: Record<Platform, string> = { instagram: "Instagram", x: "X", tiktok: "TikTok", snapchat: "Snapchat" };
