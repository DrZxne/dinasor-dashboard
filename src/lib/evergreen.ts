export type EvergreenIssue = { match: string; reason: "number" | "price" | "discount" };

const ALLOW = ["V60"]; // brew-method names that contain digits
const PRICE = /ريال|ر\.س|درهم|\bSAR\b|\bsar\b|\bSR\b/g;
const DISCOUNT = /خصم|تخفيض|٪|%|\bOFF\b|\boff\b/g;
const NUMBER = /[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?/g;

/** Flags anything that would date the content: numbers, prices and discounts. */
export function findEvergreenIssues(text: string): EvergreenIssue[] {
  let t = text;
  for (const a of ALLOW) t = t.split(a).join(" ".repeat(a.length));
  const out: EvergreenIssue[] = [];
  for (const m of t.matchAll(NUMBER)) out.push({ match: m[0], reason: "number" });
  for (const m of t.matchAll(PRICE)) out.push({ match: m[0], reason: "price" });
  for (const m of t.matchAll(DISCOUNT)) out.push({ match: m[0], reason: "discount" });
  return out;
}
