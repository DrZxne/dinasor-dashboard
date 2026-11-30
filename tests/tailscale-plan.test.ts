import { describe, it, expect } from "vitest";
import { planTailscale } from "@/lib/tailscale-plan";

const host = "desktop-8lhbipg.tailde23ed.ts.net";
const web = (port: number, target = "http://127.0.0.1:8788") => ({ [`${host}:${port}`]: { Handlers: { "/": { Proxy: target } } } });
const tcp = (...ports: number[]) => Object.fromEntries(ports.map((p) => [String(p), { HTTPS: true }]));
// The owner's PC as of 2026-11-30: other projects on 443, 8443 (funnel) and 8790.
const ownerPc = { TCP: tcp(443, 8443, 8790), Web: { ...web(443, "http://127.0.0.1:8787"), ...web(8443), ...web(8790, "http://127.0.0.1:8790") }, AllowFunnel: { [`${host}:8443`]: true } };

describe("planTailscale", () => {
  it("uses 8443 when free", () => {
    const p = planTailscale({}, 3100);
    expect(p).toMatchObject({ privatePort: 7443, funnelPort: 8443 });
  });

  it("falls back to 10000 when 8443 is used by another project", () => {
    const p = planTailscale(ownerPc, 3100);
    if ("error" in p) throw new Error(p.error);
    expect(p.funnelPort).toBe(10000);
    expect(p.commands).toEqual([
      ["serve", "--bg", "--https=7443", "http://127.0.0.1:3100"],
      ["funnel", "--bg", "--https=10000", "--set-path=/media", "http://127.0.0.1:3100/media"],
      ["funnel", "--bg", "--https=10000", "--set-path=/hooks", "http://127.0.0.1:3100/hooks"],
    ]);
  });

  it("is idempotent: our own ports already set up are reused", () => {
    const ours = { TCP: { ...ownerPc.TCP, ...tcp(7443, 10000) }, Web: { ...ownerPc.Web, ...web(7443, "http://127.0.0.1:3100"),
      [`${host}:10000`]: { Handlers: { "/media": { Proxy: "http://127.0.0.1:3100/media" }, "/hooks": { Proxy: "http://127.0.0.1:3100/hooks" } } } } };
    expect(planTailscale(ours, 3100)).toMatchObject({ privatePort: 7443, funnelPort: 10000 });
  });

  it("errors when 8443 and 10000 both taken", () => {
    const busy = { TCP: tcp(8443, 10000), Web: { ...web(8443), ...web(10000) } };
    expect(planTailscale(busy, 3100)).toHaveProperty("error");
  });

  it("errors when 7443 is used by something else", () => {
    expect(planTailscale({ TCP: tcp(7443), Web: web(7443, "http://127.0.0.1:9999") }, 3100)).toHaveProperty("error");
  });

  it("never emits reset or off commands", () => {
    for (const s of [{}, ownerPc]) {
      const p = planTailscale(s, 3100);
      if ("error" in p) continue;
      for (const c of p.commands) expect(c.join(" ")).not.toMatch(/reset|\boff\b|clear/);
    }
  });
});
