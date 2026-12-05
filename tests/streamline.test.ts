import { describe, it, expect } from "vitest";
import { openDb } from "@/lib/db";
import { freeTimes } from "@/lib/slots";
import { needsPerson, newNeedingPerson } from "@/lib/alerts";
import { unusedPages } from "@/lib/navprefs";

// Thursday 3 Dec 2026, 18:00 Riyadh.
const NOW = new Date("2026-12-03T15:00:00.000Z");

describe("free saved times", () => {
  it("hands out the next saved times nobody booked, soonest first", () => {
    const slots = [{ wd: 0, time: "18:00" }, { wd: 4, time: "20:00" }];
    expect(freeTimes(slots, [], 3, NOW)).toEqual([{ day: "2026-12-03", time: "20:00" }, { day: "2026-12-06", time: "18:00" }, { day: "2026-12-10", time: "20:00" }]);
    // Thursday 8 PM is taken by a planned post → skipped.
    expect(freeTimes(slots, ["2026-12-03T17:00:00.000Z"], 2, NOW)).toEqual([{ day: "2026-12-06", time: "18:00" }, { day: "2026-12-10", time: "20:00" }]);
    expect(freeTimes([], [], 3, NOW)).toEqual([]);
  });
});

describe("alerts only when a person is needed", () => {
  it("spots complaints, money, partners and press; praise stays quiet", () => {
    for (const s of ["ابي استرجاع فلوسي", "الكود ما يشتغل في الكوفي", "عندي مشكلة بالاشتراك", "ودنا نتعاون معكم، عندنا كوفي", "I want a refund", "صحفي من جريدة"]) expect(needsPerson(s), s).toBe(true);
    for (const s of ["😍😍", "مبروك وانا نتظر متى سحب هههه", "وين الفروع؟", "love it"]) expect(needsPerson(s), s).toBe(false);
  });
  it("counts only new items, once per chat, and starts quiet on the first run", () => {
    const db = openDb(":memory:");
    const add = (id: string, kind: string, conv: string | null, text: string, status = "new") =>
      db.prepare("INSERT INTO inbox(id,kind,platform,account_id,conversation_id,text,created_at,status) VALUES(?,?,?,?,?,?,?,?)").run(id, kind, "instagram", "A", conv, text, "2026-12-03T10:00:00Z", status);
    add("old", "comment", null, "مشكلة قديمة");
    expect(newNeedingPerson(db)).toBe(0); // first run: no flood
    add("c1", "comment", null, "تطبيقكم نصب");
    add("c2", "comment", null, "😍");
    add("d1", "dm", "conv1", "ابي استرجاع");
    add("d2", "dm", "conv1", "فلوسي انخصمت مرتين");
    add("w1", "dm", "conv2", "مرحبا", "needs_owner");
    expect(newNeedingPerson(db)).toBe(3);
    expect(newNeedingPerson(db)).toBe(0);
  });
});

describe("unused pages", () => {
  it("tasks and campaigns stay out of the menu until used", () => {
    const db = openDb(":memory:");
    expect(unusedPages(db)).toEqual(["/tasks", "/campaigns"]);
  });
});
