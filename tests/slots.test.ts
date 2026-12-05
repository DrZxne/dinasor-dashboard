import { describe, it, expect } from "vitest";
import { openDb } from "@/lib/db";
import { nextDate, slotLabel, cleanSlots, getSlots, saveSlots } from "@/lib/slots";

// Thursday 3 Dec 2026, 18:00 Riyadh (15:00 UTC).
const NOW = new Date("2026-12-03T15:00:00.000Z");

describe("saved posting times", () => {
  it("keeps the weekday and hour, moves the date to the next one coming up", () => {
    expect(nextDate({ wd: 4, time: "20:00" }, NOW)).toBe("2026-12-03"); // later today (Thursday)
    expect(nextDate({ wd: 4, time: "17:00" }, NOW)).toBe("2026-12-10"); // already passed today
    expect(nextDate({ wd: 4, time: "18:10" }, NOW)).toBe("2026-12-10"); // too close (under 15 min)
    expect(nextDate({ wd: 6, time: "09:00" }, NOW)).toBe("2026-12-05"); // Saturday
    expect(nextDate({ wd: 0, time: "21:30" }, NOW)).toBe("2026-12-06"); // Sunday
  });
  it("labels in Arabic and English", () => {
    expect(slotLabel({ wd: 4, time: "20:00" }, "en")).toBe("Thu 8 PM");
    expect(slotLabel({ wd: 4, time: "09:30" }, "ar")).toBe("الخميس 9:30 ص");
  });
  it("cleans, de-duplicates, sorts from Saturday and saves for the whole team", () => {
    expect(cleanSlots([{ wd: 4, time: "20:00" }, { wd: 4, time: "20:00" }, { wd: 6, time: "09:00" }, { wd: 9, time: "10:00" }, { wd: 1, time: "25:00" }]))
      .toEqual([{ wd: 6, time: "09:00" }, { wd: 4, time: "20:00" }]);
    const db = openDb(":memory:");
    expect(getSlots(db)).toEqual([]);
    saveSlots(db, [{ wd: 2, time: "19:00" }]);
    expect(getSlots(db)).toEqual([{ wd: 2, time: "19:00" }]);
    expect(() => saveSlots(db, "x")).toThrow();
  });
});
