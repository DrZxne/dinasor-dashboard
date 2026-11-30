// Shared by server and browser (no Node imports).
export type Platform = "instagram" | "x" | "tiktok" | "snapchat";
export type PostKind = "post" | "story" | "reel" | "video";

/** Which platforms each kind can go to. Stories: Instagram + Snapchat only. X: posts and videos only. */
export const KIND_TARGETS: Record<PostKind, Platform[]> = {
  story: ["instagram", "snapchat"],
  post: ["instagram", "x"],
  reel: ["instagram", "tiktok", "snapchat", "x"],
  video: ["instagram", "tiktok", "snapchat", "x"],
};
export function targetsFor(kind: PostKind): Platform[] { return [...KIND_TARGETS[kind]]; }
