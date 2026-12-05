import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { setSetting } from "@/lib/repo";
import { parseCsv, readSheet, sheetCsvUrl, cleanHandle, syncCafes, listCafes, updateCafe, findLogo, cafesForAi } from "@/lib/cafes";
import { getAbout, saveAbout } from "@/lib/about";
import { factsForAi } from "@/lib/facts";

let db: Db, admin: User;
beforeEach(() => { db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193"); });
const csv = (body: string) => (async () => new Response(body, { status: 200, headers: { "content-type": "text/csv" } })) as unknown as typeof fetch;

describe("café sheet", () => {
  it("turns the share link into its CSV download, and only for Google Sheets", () => {
    expect(sheetCsvUrl("https://docs.google.com/spreadsheets/d/1HFhQJV6W-BS4lQaVNVkYqGaa7vGxKuksA325DOzzP8U/edit?gid=0#gid=0"))
      .toBe("https://docs.google.com/spreadsheets/d/1HFhQJV6W-BS4lQaVNVkYqGaa7vGxKuksA325DOzzP8U/export?format=csv&gid=0");
    expect(() => sheetCsvUrl("https://evil.example/spreadsheets/d/1HFhQJV6W-BS4lQaVNVkYqGaa7vGxKuksA325DOzzP8U")).toThrow();
    expect(() => sheetCsvUrl("http://localhost:3100/x")).toThrow();
  });
  it("reads plain names, or a header row with city and Instagram", () => {
    expect(parseCsv('"Café, One"\r\nTwo\n\nTwo\n')).toEqual([["Café, One"], ["Two"], ["Two"]]);
    expect(readSheet(parseCsv("Brew\nSWAJ Coffee\nbrew \n")).map((c) => c.name)).toEqual(["Brew", "SWAJ Coffee"]);
    expect(readSheet(parseCsv("Name,City,Instagram\nBrew,Khobar,@brew.sa\nKiff,,instagram.com/kiff_cafe/"))).toEqual([
      { name: "Brew", city: "Khobar", instagram: "brew.sa", logo: null }, { name: "Kiff", city: null, instagram: "kiff_cafe", logo: null }]);
    expect(cleanHandle("bad!handle")).toBeNull();
  });
  it("syncs: adds, keeps team edits, marks cafés that left, logs changes after the first sync", async () => {
    let r = await syncCafes(db, csv("Brew\nKiff\nSwaj"));
    expect(r.added).toHaveLength(3);
    expect(db.prepare("SELECT COUNT(*) n FROM whats_new").get()).toEqual({ n: 0 }); // first sync stays quiet
    const brew = listCafes(db).find((c) => c.name === "Brew")!;
    updateCafe(db, brew.id, { city: "Khobar", instagram: "@Brew.SA" }, admin);
    r = await syncCafes(db, csv("Brew\nSwaj\nNew One"));
    expect(r.added).toEqual(["New One"]);
    expect(r.left).toEqual(["Kiff"]);
    const after = listCafes(db);
    expect(after.find((c) => c.name === "Brew")).toMatchObject({ city: "Khobar", instagram: "brew.sa", active: true });
    expect(after.find((c) => c.name === "Kiff")?.active).toBe(false);
    const logged = (db.prepare("SELECT type, cafe FROM whats_new ORDER BY id").all() as { type: string; cafe: string }[]).map((x) => `${x.type}:${x.cafe}`);
    expect(logged).toEqual(["cafe_added:New One", "cafe_removed:Kiff"]);
    expect(cafesForAi(db)).toContain("Brew (Khobar)");
    expect(cafesForAi(db)).not.toContain("Kiff");
  });
  it("refuses a sheet that isn't shared (Google sends a sign-in page)", async () => {
    await expect(syncCafes(db, csv("<!DOCTYPE html><html>sign in</html>"))).rejects.toThrow(/Anyone with the link/);
  });
});

describe("café logos", () => {
  it("keeps a copy of the Instagram profile picture found through bundle.social", async () => {
    await syncCafes(db, csv("Brew"));
    const c = listCafes(db)[0];
    await expect(findLogo(db, os.tmpdir(), c.id, admin, csv(""))).rejects.toThrow(/Instagram username/);
    updateCafe(db, c.id, { instagram: "brew.sa" }, admin);
    await expect(findLogo(db, os.tmpdir(), c.id, admin, csv(""))).rejects.toThrow(/bundle.social key/);
    setSetting(db, "bundle_api_key", "k"); setSetting(db, "bundle_team_id", "t1");
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(200)]);
    const calls: string[] = [];
    const f = (async (url: string) => {
      calls.push(String(url));
      if (String(url).includes("api.bundle.social")) return new Response(JSON.stringify({ exists: true, data: { profile_picture_url: "https://cdn.example/p.png" } }), { status: 200 });
      return new Response(png, { status: 200, headers: { "content-type": "image/png" } });
    }) as unknown as typeof fetch;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cafe-"));
    const out = await findLogo(db, dir, c.id, admin, f);
    expect(calls[0]).toContain("/api/v1/misc/instagram/tags?teamId=t1&username=brew.sa");
    expect(out.logoMediaId).toBeTruthy();
    const denied = (async () => new Response(JSON.stringify({ type: "RECONNECT_REQUIRED" }), { status: 403 })) as unknown as typeof fetch;
    await expect(findLogo(db, dir, c.id, admin, denied)).rejects.toThrow(/Facebook login/);
  });
});

describe("about Dinasor", () => {
  it("starts from the file, saves the team's copy, and the AI reads it without prices", async () => {
    const first = getAbout(db, "content/about-dinasor.md");
    expect(first.saved).toBe(false);
    expect(first.text).toContain("Eastern Province");
    saveAbout(db, "We are in Khobar, Dammam and Saihat only.\nالسعر 119 ريال", admin);
    await syncCafes(db, csv("Brew"));
    const f = factsForAi(db, "2026-12-05", "content/whats-new.md");
    expect(f).toContain("Khobar, Dammam and Saihat only");
    expect(f).toContain("Partner cafés right now (1): Brew");
    expect(f).not.toMatch(/119|ريال/);
    expect(() => saveAbout(db, "  ", admin)).toThrow();
  });
});
