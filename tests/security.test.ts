import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { openDb } from "@/lib/db";
import { getSetting, setSetting, saveAccount, getAccount } from "@/lib/repo";
import { seal, open, sealExisting, isSealed } from "@/lib/secret-box";
import { checkLogin, failLogin, passLogin, resetGuard } from "@/lib/login-guard";

const SECRET = "test-secret-0123456789abcdef";
describe("secrets at rest", () => {
  let before: string | undefined;
  beforeEach(() => { before = process.env.SESSION_SECRET; process.env.SESSION_SECRET = SECRET; });
  afterEach(() => { if (before === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = before; });

  it("API keys and account tokens are stored encrypted and read back in plain", () => {
    const db = openDb(":memory:");
    setSetting(db, "zernio_api_key", "sk_live_abc");
    setSetting(db, "post_slots", "[]");
    const raw = (k: string) => (db.prepare("SELECT value FROM settings WHERE key=?").get(k) as { value: string }).value;
    expect(isSealed(raw("zernio_api_key"))).toBe(true);
    expect(raw("zernio_api_key")).not.toContain("sk_live");
    expect(raw("post_slots")).toBe("[]");
    expect(getSetting(db, "zernio_api_key")).toBe("sk_live_abc");
    saveAccount(db, { platform: "instagram", handle: "dinasorapp", status: "connected", token: { accountId: "A1" } });
    expect((db.prepare("SELECT token_json t FROM accounts").get() as { t: string }).t).not.toContain("A1");
    expect(getAccount(db, "instagram")!.token).toEqual({ accountId: "A1" });
  });
  it("old plain values get encrypted at start-up; a wrong secret reads as not set", () => {
    const db = openDb(":memory:");
    db.prepare("INSERT INTO settings(key,value) VALUES('anthropic_api_key','sk-ant-x')").run();
    db.prepare("INSERT INTO accounts(platform,handle,token_json,status,updated_at) VALUES('tiktok','d','{\"accountId\":\"T\"}','connected','x')").run();
    expect(sealExisting(db)).toBe(2);
    expect(sealExisting(db)).toBe(0);
    expect(getSetting(db, "anthropic_api_key")).toBe("sk-ant-x");
    const sealed = seal("hello");
    process.env.SESSION_SECRET = "another-secret-9876543210";
    expect(open(sealed)).toBeNull();
    expect(getSetting(db, "anthropic_api_key")).toBeNull();
  });
});

describe("login guard", () => {
  beforeEach(() => resetGuard());
  it("5 wrong a minute → wait; 10 in a day → locked an hour (alert once)", () => {
    let t = 0;
    for (let i = 0; i < 5; i++) failLogin("owner", (t += 1000));
    expect(checkLogin("owner", t)).toMatchObject({ ok: false, reason: "slow_down" });
    expect(checkLogin("someone", t).ok).toBe(true); // others not blocked
    t += 61_000;
    const locks = [];
    for (let i = 0; i < 5; i++) locks.push(failLogin("owner", (t += 1000)));
    expect(locks.filter(Boolean)).toHaveLength(1);
    expect(checkLogin("owner", t + 30 * 60_000)).toMatchObject({ ok: false, reason: "locked" });
    expect(checkLogin("owner", t + 61 * 60_000).ok).toBe(true);
    passLogin("owner");
  });
  it("many names guessed at once → everyone waits", () => {
    for (let i = 0; i < 30; i++) failLogin(`name${i}`, 1000 + i);
    expect(checkLogin("owner", 2000)).toMatchObject({ ok: false, reason: "busy" });
    expect(checkLogin("owner", 1000 + 10 * 60_000 + 50).ok).toBe(true);
  });
});
