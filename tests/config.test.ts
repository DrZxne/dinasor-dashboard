import { describe, it, expect } from "vitest";
import { loadConfig, ConfigError } from "@/lib/config";

const base = { PUBLIC_BASE_URL: "https://pc.tail.ts.net:8443", PIN_HASH: "salt:hash", SESSION_SECRET: "x".repeat(32) };

describe("loadConfig", () => {
  it("loads defaults", () => {
    const c = loadConfig(base);
    expect(c.port).toBe(3100);
    expect(c.dataDir).toBe("./data");
    expect(c.publicBaseUrl).toBe("https://pc.tail.ts.net:8443");
  });
  it("throws listing all missing keys", () => {
    try { loadConfig({}); throw new Error("no throw"); }
    catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      const m = (e as Error).message;
      for (const k of ["PUBLIC_BASE_URL", "PIN_HASH", "SESSION_SECRET"]) expect(m).toContain(k);
    }
  });
  it("rejects non-https publicBaseUrl", () => {
    expect(() => loadConfig({ ...base, PUBLIC_BASE_URL: "http://x.y" })).toThrow(/https/);
  });
  it("reads optional private base url", () => {
    expect(loadConfig({ ...base, PRIVATE_BASE_URL: "https://pc.tail.ts.net:7443" }).privateBaseUrl).toBe("https://pc.tail.ts.net:7443");
  });
});
