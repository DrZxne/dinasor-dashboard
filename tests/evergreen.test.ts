import { describe, it, expect } from "vitest";
import { findEvergreenIssues } from "@/lib/evergreen";
const reasons = (t: string) => findEvergreenIssues(t).map((i) => `${i.reason}:${i.match}`);
describe("evergreen", () => {
  it("arabic-indic digits and riyal", () => { const r = reasons("بأقل من ٤ ريال"); expect(r).toContain("number:٤"); expect(r).toContain("price:ريال"); });
  it("western digits and SAR", () => { const r = reasons("119 SAR"); expect(r).toContain("number:119"); expect(r).toContain("price:SAR"); });
  it("discount words and percent", () => { const r = reasons("خصم ٢٠٪"); expect(r).toContain("discount:خصم"); expect(r).toContain("number:٢٠"); expect(r).toContain("discount:٪"); });
  it("clean text has no issues", () => { expect(findEvergreenIssues("اختبر نفسك")).toEqual([]); });
  it("allowlisted brew names pass", () => { expect(findEvergreenIssues("قهوة V60 اليوم")).toEqual([]); });
  it("other numbers are flagged", () => { expect(reasons("قهوة 3 in 1")).toContain("number:3"); expect(reasons("خدمة 24/7").length).toBeGreaterThan(0); });
  it("riyal with prefix ba is caught", () => { expect(reasons("بـ119 ريال")).toEqual(expect.arrayContaining(["number:119", "price:ريال"])); });
});
