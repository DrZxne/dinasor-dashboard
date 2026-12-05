// Claude for replies, facts, weekly plans and reports. One stable, cached system prompt with the
// brand rules; per-call content after it. Every result is re-checked against the evergreen rule.
import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { findEvergreenIssues } from "./evergreen";

export const MODEL = "claude-opus-5-5";

export const ReplyDraft = z.object({
  reply: z.string().describe("The reply in Saudi dialect, ready to send"),
  action: z.enum(["auto", "wait"]).describe("auto = simple and safe to send; wait = a person must decide"),
  category: z.enum(["praise", "question", "quiz_answer", "how_it_works", "cafes", "link", "complaint", "billing", "partnership", "press", "negative", "spam", "other"]),
  reason: z.string().describe("One short sentence, in English, why"),
});
export type ReplyDraft = z.infer<typeof ReplyDraft>;

export const FactEntry = z.object({
  type: z.enum(["cafe_added", "cafe_removed", "promo", "price_change", "faq", "other"]),
  cafe: z.string().nullable(), city: z.string().nullable(),
  start_date: z.string().nullable().describe("YYYY-MM-DD or null"), end_date: z.string().nullable().describe("YYYY-MM-DD or null"),
  summary: z.string().describe("One clear line in Arabic"),
});
export type FactEntry = z.infer<typeof FactEntry>;

export const PlanItem = z.object({
  day: z.string().describe("YYYY-MM-DD"), time: z.string().describe("HH:MM Riyadh"),
  kind: z.enum(["story", "post", "reel"]),
  template: z.enum(["story-fact", "story-quiz", "story-thisorthat", "story-truefalse", "story-question", "story-glossary", "feed-post", "none"]),
  fields: z.array(z.object({ name: z.string(), value: z.string() })).describe("Template fields (label, headline, body, cta, question, a, b, c, ...). Empty for reels."),
  caption: z.string().describe("Caption for posts/reels; empty for stories"),
  script: z.string().describe("For reels: hook, shots and closing line. Empty otherwise."),
  why: z.string().describe("One line: why this item, in English"),
});
export const WeeklyPlan = z.object({ items: z.array(PlanItem), note: z.string() });
export type WeeklyPlan = z.infer<typeof WeeklyPlan>;

export const WeeklyReport = z.object({
  headline: z.string(), went_well: z.array(z.string()), didnt: z.array(z.string()),
  top_posts: z.array(z.object({ id: z.string(), why: z.string() })), suggestions: z.array(z.string()),
});
export type WeeklyReport = z.infer<typeof WeeklyReport>;

export const LibraryTags = z.object({
  posts: z.array(z.object({ id: z.string(), format: z.string(), hook: z.string(), topic: z.string(), cafe: z.string().nullable() })),
  what_works: z.string().describe("Short bullet list in English of patterns that perform, with evidence"),
});

/** The brand rules every call sees. Stable text first so it caches. */
export const CaptionIdeas = z.object({ captions: z.array(z.string()).describe("3 caption options in Saudi Arabic, no prices or numbers") });
export type CaptionIdeas = z.infer<typeof CaptionIdeas>;
export const PostKit = z.object({
  seen: z.string().describe("One line in English: what the frames show"),
  captions: z.array(z.string()).describe("3 caption options in Saudi Arabic about what the video shows, no hashtags, no prices or numbers"),
  hashtags: z.array(z.string()).describe("3-6 hashtags, mostly from TAG POOL; at most 2 new ones, Arabic, relevant"),
});
export type PostKit = z.infer<typeof PostKit>;

export function brandSystem(): string {
  const read = (p: string) => { try { return fs.readFileSync(p, "utf8"); } catch { return ""; } };
  return [
    "You work for Dinasor (ديناصور), a monthly coffee subscription app in Saudi Arabia: subscribers get one QR code per day for one free cup at any partner café.",
    "Hard rules: never state prices, discounts or plan numbers (point to the app / link in bio instead). Never invent café names, promos, dates or promises: facts come only from the FACTS section. Never use AI to draw Arabic text; you only write text.",
    "Complaints, billing, partnerships, press, influencers, negativity or anything unclear always wait for a person.",
    "--- REPLY PLAYBOOK ---", read("playbooks/replies.md"),
    "--- CONTENT PLAYBOOK ---", read("playbooks/videos-and-content.md"),
  ].join("\n\n");
}

export interface Ai {
  draftReply(input: { platform: string; kind: "comment" | "dm"; text: string; author: string; postCaption?: string; history?: string[]; facts: string; examples: { text: string; reply: string }[];
    /** What a teammate added to explain the message or say how to answer. */ note?: string }): Promise<ReplyDraft>;
  parseFact(line: string, today: string): Promise<FactEntry>;
  weeklyPlan(input: { weekStart: string; facts: string; whatWorks: string; lastWeek: string }): Promise<WeeklyPlan>;
  weeklyReport(input: { weekStart: string; stats: string }): Promise<WeeklyReport>;
  captionIdeas?(input: { kind: string; idea: string; facts: string; whatWorks: string }): Promise<CaptionIdeas>;
  postKit?(input: { kind: string; idea: string; frames: string[]; facts: string; whatWorks: string; tagPool: string[] }): Promise<PostKit>;
  tagLibrary(posts: { id: string; platform: string; caption: string; views: number; likes: number; comments: number; shares: number }[]): Promise<z.infer<typeof LibraryTags>>;
}

/** Real implementation. Returns null when no Anthropic key is set (the app still works, minus drafts). */
export function claudeAi(apiKey: string | undefined): Ai | null {
  if (!apiKey) return null;
  const client = new Anthropic({ apiKey });
  const system = [{ type: "text" as const, text: brandSystem(), cache_control: { type: "ephemeral" as const } }];
  async function ask<T extends z.ZodType>(schema: T, user: string | Anthropic.ContentBlockParam[], effort: "low" | "medium" | "high", maxTokens = 8000): Promise<z.infer<T>> {
    const r = await client.messages.parse({
      model: MODEL, max_tokens: maxTokens, system,
      output_config: { effort, format: zodOutputFormat(schema) },
      messages: [{ role: "user", content: user }],
    });
    if (r.stop_reason === "refusal" || !r.parsed_output) throw new Error(`Claude returned no result (${r.stop_reason})`);
    return r.parsed_output as z.infer<T>;
  }
  return {
    async draftReply(i) {
      const ex = i.examples.map((e) => `- «${e.text}» → «${e.reply}»`).join("\n");
      const d = await ask(ReplyDraft, [
        `FACTS:\n${i.facts}`, ex ? `APPROVED EXAMPLES (match this voice):\n${ex}` : "",
        `Draft a reply to this ${i.platform} ${i.kind === "dm" ? "direct message" : "comment"} from ${i.author}.`,
        i.postCaption ? `The post it is on: «${i.postCaption}»` : "", i.history?.length ? `Earlier messages in this chat (newest last):\n${i.history.join("\n")}` : "",
        `Message to answer: «${i.text}»`,
        i.note ? `A teammate adds this context (follow it; it outranks your guesses, never the hard rules): «${i.note}»` : "",
      ].filter(Boolean).join("\n\n"), "low", 2000);
      // Belt and braces: a draft with a number/price never auto-sends.
      if (findEvergreenIssues(d.reply).some((x) => x.reason !== "number") ) return { ...d, action: "wait", reason: `${d.reason} (draft mentions a price)` };
      return d;
    },
    parseFact: (line, today) => ask(FactEntry, `Today is ${today}. Turn this one-line update from the owner into a structured fact:\n«${line}»`, "low", 1500),
    weeklyPlan: (i) => ask(WeeklyPlan, [
      `FACTS:\n${i.facts}`, `WHAT WORKS:\n${i.whatWorks || "(no data yet)"}`, `LAST WEEK:\n${i.lastWeek || "(nothing yet)"}`,
      `Plan the week starting ${i.weekStart} (Sunday) in Asia/Riyadh: one story every day (rotate fact, quiz, this-or-that, true/false, question, glossary), 2 feed posts, and 3 reels (scripts only; a person films them).`,
      "All on-image text and captions in Saudi Arabic, short, no prices or numbers. Stories go out around 09:00-10:00, posts and reels in the evening (19:00-21:00).",
    ].join("\n\n"), "medium", 16000),
    weeklyReport: (i) => ask(WeeklyReport, `Write the weekly social report for the week starting ${i.weekStart}, in English, short and specific. Data:\n${i.stats}`, "medium", 6000),
    captionIdeas: (i) => ask(CaptionIdeas, [
      `FACTS:
${i.facts}`, `WHAT WORKS:
${i.whatWorks || "(no data yet)"}`,
      `Write 3 different captions for a ${i.kind} about: «${i.idea || "a coffee moment with Dinasor"}». Saudi Arabic, short, warm, 1-2 emojis from ☕ 💛 🌿 🦖, end with a soft call to the app. No prices, discounts or numbers.`,
    ].join("\n\n"), "low", 2000),
    postKit: (i) => ask(PostKit, [
      ...i.frames.slice(0, 4).map((data) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data } })),
      { type: "text" as const, text: [
        `FACTS:\n${i.facts}`, `WHAT WORKS:\n${i.whatWorks || "(no data yet)"}`, `TAG POOL:\n${i.tagPool.join(" ") || "(none)"}`,
        `These are frames from a ${i.kind} we are about to post.${i.idea ? ` The owner's note: «${i.idea}».` : ""}`,
        "Write 3 different captions in Saudi Arabic that fit what the frames actually show: short hook first line, warm, 1-2 emojis from ☕ 💛 🌿 🦖, end with a soft call to the app. Don't name a café unless it is in FACTS and clearly visible. No hashtags in the captions, no prices, discounts or numbers.",
        "Then pick 3-6 hashtags, mostly from TAG POOL.",
      ].join("\n\n") },
    ], "low", 3000),
    tagLibrary: (posts) => ask(LibraryTags, `Tag each post (format, hook, topic, café if any) and summarize what works. Posts (JSON):\n${JSON.stringify(posts)}`, "medium", 16000),
  };
}
