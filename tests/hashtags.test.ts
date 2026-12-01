import { describe, it, expect } from "vitest";
import { openDb } from "@/lib/db";
import { normalizeTag, parseTags, addTags, removeTags, toggleSet, tagsIn, getSets, saveSets, topTags, DEFAULT_SETS } from "@/lib/hashtags";

describe("hashtag helpers", () => {
  it("normalizes and parses", () => {
    expect(normalizeTag("قهوة مختصة")).toBe("#قهوة_مختصة");
    expect(normalizeTag("##coffee!")).toBe("#coffee");
    expect(normalizeTag("  ")).toBe("");
    expect(parseTags("#قهوة, ديناصور ، #قهوة fyp")).toEqual(["#قهوة", "#ديناصور", "#fyp"]);
  });
  it("adds to one hashtag line at the end, without duplicates", () => {
    const a = addTags("كوبك اليومي ☕", ["#قهوة", "#ديناصور"]);
    expect(a).toBe("كوبك اليومي ☕\n\n#قهوة #ديناصور");
    expect(addTags(a, ["#ديناصور", "#fyp"])).toBe("كوبك اليومي ☕\n\n#قهوة #ديناصور #fyp");
    expect(addTags("", ["#a"])).toBe("#a");
    expect(addTags("Hi #FYP", ["#fyp"])).toBe("Hi #FYP");
  });
  it("removes and toggles sets", () => {
    const c = "نص\n\n#قهوة #ديناصور #fyp";
    expect(removeTags(c, ["#ديناصور"])).toBe("نص\n\n#قهوة #fyp");
    expect(removeTags("نص\n\n#قهوة", ["#قهوة"])).toBe("نص");
    expect(toggleSet(c, ["#قهوة", "#ديناصور"])).toBe("نص\n\n#fyp");
    expect(tagsIn(toggleSet("نص", ["#قهوة", "#ديناصور"]))).toEqual(["#قهوة", "#ديناصور"]);
  });
  it("stores sets and ranks tags from past posts", () => {
    const db = openDb(":memory:");
    expect(getSets(db)).toEqual(DEFAULT_SETS);
    const saved = saveSets(db, [{ name: " Riyadh ", tags: "الرياض, #كافيهات_الرياض", auto: true }, { name: "", tags: ["#x"] }]);
    expect(saved).toEqual([{ name: "Riyadh", tags: ["#الرياض", "#كافيهات_الرياض"], auto: true }]);
    expect(getSets(db)).toEqual(saved);
    const ins = db.prepare("INSERT INTO library(remote_id,platform,caption,views) VALUES(?,?,?,?)");
    ins.run("1", "instagram", "a #قهوة #ديناصور", 100); ins.run("2", "tiktok", "b #قهوة #ديناصور #قهوة", 300); ins.run("3", "tiktok", "c #قهوة #once", 50);
    expect(topTags(db)).toEqual([{ tag: "#قهوة", posts: 3, avgViews: 150 }, { tag: "#ديناصور", posts: 2, avgViews: 200 }]);
  });
});
