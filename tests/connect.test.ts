import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, createUser, acceptInvite, TeamError, type User } from "@/lib/users";
import { getAccount, getSetting } from "@/lib/repo";
import { signState, verifyState, igAuthUrl, xAuthUrl, pkce, completeInstagram, completeX, connectZernio, refreshInstagramIfDue, disconnect } from "@/lib/connect";
import { fakeFetch } from "./publish/helpers";

const SECRET = "s".repeat(32);
const T0 = new Date("2026-12-01T09:00:00.000Z");
const days = (d: number) => new Date(T0.getTime() + d * 864e5);
const ig = { appId: "IGAPP", appSecret: "IGSEC", redirectUri: "https://pc.ts.net:7443/api/connect/instagram/callback" };
const x = { clientId: "XCID", clientSecret: "XSEC", redirectUri: "https://pc.ts.net:7443/api/connect/x/callback" };
let db: Db, admin: User;
beforeEach(() => { db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193"); });

describe("oauth state", () => {
  it("round-trips, rejects tampering and expiry", () => {
    const s = signState(SECRET, { platform: "x", userId: admin.id, nonce: "n1" }, T0);
    expect(verifyState(SECRET, s, "x", T0)).toMatchObject({ userId: admin.id, nonce: "n1" });
    expect(verifyState(SECRET, s, "instagram", T0)).toBeNull();
    expect(verifyState(SECRET, s + "x", "x", T0)).toBeNull();
    expect(verifyState("o".repeat(32), s, "x", T0)).toBeNull();
    expect(verifyState(SECRET, s, "x", new Date(T0.getTime() + 11 * 60_000))).toBeNull();
  });

  it("builds authorize urls with the right scopes", () => {
    const u = new URL(igAuthUrl(ig, "ST"));
    expect(u.origin).toBe("https://www.instagram.com");
    expect(u.searchParams.get("scope")).toContain("instagram_business_content_publish");
    expect(u.searchParams.get("redirect_uri")).toBe(ig.redirectUri);
    const { challenge } = pkce();
    const xu = new URL(xAuthUrl(x, "ST", challenge));
    expect(xu.searchParams.get("scope")).toBe("tweet.read tweet.write users.read media.write offline.access");
    expect(xu.searchParams.get("code_challenge_method")).toBe("S256");
  });
});

describe("connections", () => {
  it("instagram callback stores long-lived token and handle", async () => {
    const f = fakeFetch((u) => {
      if (u.startsWith("https://api.instagram.com/oauth/access_token")) return [200, { access_token: "SHORT", user_id: 111 }];
      if (u.includes("grant_type=ig_exchange_token")) return [200, { access_token: "LONG", token_type: "bearer", expires_in: 5184000 }];
      if (u.includes("/me?")) return [200, { user_id: "17841400000", username: "dinasorapp", id: "999" }];
      return [404, {}];
    });
    await completeInstagram(db, ig, "CODE#_", admin, f.fn, T0);
    expect(f.calls[0].body).toMatchObject({ client_id: "IGAPP", client_secret: "IGSEC", grant_type: "authorization_code", code: "CODE", redirect_uri: ig.redirectUri });
    expect(getAccount(db, "instagram")).toMatchObject({ handle: "dinasorapp", status: "connected", token: { accessToken: "LONG", userId: "17841400000", refreshedAt: T0.toISOString() } });
  });

  it("instagram token refreshes after 50 days; revoked token marks reconnect", async () => {
    const ok = fakeFetch(() => [200, { access_token: "LONG2", expires_in: 5184000 }]);
    await completeInstagram(db, ig, "C", admin, fakeFetch((u) => u.includes("ig_exchange_token") ? [200, { access_token: "LONG", expires_in: 5184000 }]
      : u.includes("/me?") ? [200, { user_id: "1", username: "d" }] : [200, { access_token: "S", user_id: 1 }]).fn, T0);
    expect(await refreshInstagramIfDue(db, ok.fn, days(49))).toBe(false);
    expect(ok.calls).toHaveLength(0);
    expect(await refreshInstagramIfDue(db, ok.fn, days(50))).toBe(true);
    expect(ok.calls[0].url).toContain("grant_type=ig_refresh_token");
    expect(getAccount(db, "instagram")!.token).toMatchObject({ accessToken: "LONG2" });
    const bad = fakeFetch(() => [400, { error: { message: "Error validating access token", code: 190 } }]);
    await refreshInstagramIfDue(db, bad.fn, days(101));
    expect(getAccount(db, "instagram")!.status).toBe("reconnect_needed");
  });

  it("x callback stores access+refresh token", async () => {
    let auth: string | null = null;
    const f = fakeFetch((u, init) => {
      if (u.endsWith("/2/oauth2/token")) { auth = new Headers(init.headers).get("authorization"); return [200, { access_token: "XA", refresh_token: "XR", expires_in: 7200 }]; }
      if (u.endsWith("/2/users/me")) return [200, { data: { id: "42", username: "dinasorapp" } }];
      return [404, {}];
    });
    await completeX(db, x, "CODE", "VERIFIER", admin, f.fn, T0);
    expect(f.calls[0].body).toMatchObject({ grant_type: "authorization_code", code: "CODE", code_verifier: "VERIFIER", redirect_uri: x.redirectUri });
    expect(auth).toBe(`Basic ${Buffer.from("XCID:XSEC").toString("base64")}`);
    expect(getAccount(db, "x")).toMatchObject({ handle: "dinasorapp", status: "connected", token: { accessToken: "XA", refreshToken: "XR" } });
  });

  it("zernio key saved only when accounts call succeeds", async () => {
    const bad = fakeFetch(() => [401, { error: "Invalid API key" }]);
    await expect(connectZernio(db, "sk_bad", admin, bad.fn)).rejects.toThrow(/Invalid API key/);
    expect(getSetting(db, "zernio_api_key")).toBeNull();
    const good = fakeFetch(() => [200, { accounts: [
      { _id: "acc_tt", platform: "tiktok", username: "dinasorapp", isActive: true, needsReconnection: false },
      { _id: "acc_ig", platform: "instagram", username: "dinasorapp", isActive: true },
    ] }]);
    const r = await connectZernio(db, "sk_good", admin, good.fn);
    expect(r.connected).toEqual(["instagram", "tiktok"]);
    expect(getSetting(db, "zernio_api_key")).toBe("sk_good");
    expect(getAccount(db, "tiktok")).toMatchObject({ handle: "dinasorapp", status: "connected", token: { accountId: "acc_tt" } });
    expect(getAccount(db, "instagram")).toMatchObject({ status: "connected", token: { accountId: "acc_ig", via: "zernio" } });
  });

  it("a direct Instagram login is not overwritten by Zernio", async () => {
    const { saveAccount } = await import("@/lib/repo");
    saveAccount(db, { platform: "instagram", handle: "dinasorapp", status: "connected", token: { accessToken: "DIRECT", userId: "1" } });
    await connectZernio(db, "sk", admin, fakeFetch(() => [200, { accounts: [{ _id: "acc_ig", platform: "instagram", username: "dinasorapp", isActive: true }] }]).fn);
    expect(getAccount(db, "instagram")!.token).toMatchObject({ accessToken: "DIRECT" });
  });

  it("only admins connect or disconnect", async () => {
    const { inviteCode } = createUser(db, { name: "Ed", role: "editor" }, admin, T0);
    const editor = acceptInvite(db, inviteCode, "135790", T0);
    await expect(connectZernio(db, "sk", editor, fakeFetch(() => [200, { accounts: [] }]).fn)).rejects.toThrow(TeamError);
    expect(() => disconnect(db, "x", editor)).toThrow(TeamError);
  });
});

describe("instagram via zernio", () => {
  it("token refresh never touches a Zernio-linked Instagram", async () => {
    const { saveAccount } = await import("@/lib/repo");
    saveAccount(db, { platform: "instagram", handle: "d", status: "connected", token: { accountId: "acc_ig", via: "zernio" } });
    const f = fakeFetch(() => [400, {}]);
    expect(await refreshInstagramIfDue(db, f.fn, days(100))).toBe(false);
    expect(f.calls).toHaveLength(0);
    expect(getAccount(db, "instagram")!.status).toBe("connected");
  });
});
