// Connection health per platform. Plain module (no Next.js imports) so background jobs can use it.
import { runtime } from "./runtime";
import { getAccount, type Platform } from "./repo";

export type LineState = "on" | "stopped" | "off" | "hand";
export type Line = { platform: Platform; state: LineState; handle: string | null };
export const PLATFORMS: Platform[] = ["instagram", "x", "tiktok", "snapchat"];
export const PLATFORM_LABEL: Record<Platform, string> = { instagram: "Instagram", x: "X", tiktok: "TikTok", snapchat: "Snapchat" };

export function lines(): Line[] {
  const { db } = runtime();
  return PLATFORMS.map((p) => {
    const a = getAccount(db, p);
    const state: LineState = a?.status === "connected" ? "on" : a?.status === "reconnect_needed" ? "stopped" : p === "snapchat" ? "hand" : "off";
    return { platform: p, state, handle: a?.handle ?? null };
  });
}

