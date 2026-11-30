import { describe, it, expect } from "vitest";
import { hashPin, verifyPin, signSession, verifySession, isPublicPath } from "@/lib/auth";

const secret = "s".repeat(32);
describe("auth", () => {
  it("verifyPin accepts correct, rejects wrong", () => {
    const h = hashPin("4821");
    expect(verifyPin("4821", h)).toBe(true);
    expect(verifyPin("4822", h)).toBe(false);
    expect(verifyPin("4821", "garbage")).toBe(false);
  });
  it("session carries the user and expires after 30 days", async () => {
    const t0 = Date.UTC(2026, 11, 1);
    const tok = await signSession(secret, { userId: "u_AB-c1", epoch: 3 }, t0);
    expect(await verifySession(secret, tok, t0 + 29 * 864e5)).toEqual({ userId: "u_AB-c1", epoch: 3 });
    expect(await verifySession(secret, tok, t0 + 31 * 864e5)).toBeNull();
    expect(await verifySession("other".repeat(8), tok, t0)).toBeNull();
    expect(await verifySession(secret, tok + "x", t0)).toBeNull();
    expect(await verifySession(secret, tok.replace("u_AB-c1", "u_other"), t0)).toBeNull();
  });
  it("public paths only", () => {
    for (const p of ["/media/abc", "/hooks/x", "/login", "/api/login", "/manifest.webmanifest", "/icons/192.png", "/invite/AbC-12_x", "/api/invite/AbC-12_x"]) expect(isPublicPath(p)).toBe(true);
    for (const p of ["/", "/settings", "/api/posts", "/media/../settings", "/media", "/loginx", "/hooks", "/invite", "/invite/a/b", "/api/team"]) expect(isPublicPath(p)).toBe(false);
  });
});

describe("absoluteUrl", async () => {
  const { absoluteUrl } = await import("@/lib/session");
  it("uses the browser's host behind the Tailscale proxy", () => {
    const req = new Request("http://localhost:3100/", { headers: { host: "desktop-8lhbipg.tailde23ed.ts.net:7443" } });
    expect(absoluteUrl(req, "/login")).toBe("https://desktop-8lhbipg.tailde23ed.ts.net:7443/login");
  });
  it("falls back to PRIVATE_BASE_URL when only localhost is visible", () => {
    process.env.PRIVATE_BASE_URL = "https://pc.ts.net:7443";
    expect(absoluteUrl(new Request("http://localhost:3100/x", { headers: { host: "127.0.0.1:3100" } }), "/login")).toBe("https://pc.ts.net:7443/login");
    delete process.env.PRIVATE_BASE_URL;
  });
});
