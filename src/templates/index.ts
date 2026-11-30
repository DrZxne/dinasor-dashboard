export type TemplateId = "story-fact" | "story-quiz" | "story-thisorthat" | "story-truefalse" | "story-question" | "story-glossary" | "feed-post" | "x-card" | "video-cover";
export type TemplateDef = { w: number; h: number; ground: "bean" | "sun" | "photo"; fields: string[]; body: (f: Record<string, string>) => string };

const lock = (ground: string) => `<div class="lock"><img src="{{asset}}/brand/mascot.png"><img class="w" src="{{asset}}/brand/wordmark-${ground === "sun" ? "espresso" : "yellow"}.png"></div>`;

export const TEMPLATES: Record<TemplateId, TemplateDef> = {
  "story-fact": { w: 1080, h: 1920, ground: "bean", fields: ["label", "headline", "body", "cta"],
    body: (f) => `<span class="pill">${f.label}</span><h1>${f.headline}</h1><i class="bar"></i><p>${f.body}</p><span class="cta">${f.cta}</span>` },
  "story-quiz": { w: 1080, h: 1920, ground: "sun", fields: ["label", "question", "a", "b", "c", "cta"],
    body: (f) => `<span class="pill">${f.label}</span><h1>${f.question}</h1><div class="opts"><div class="opt"><b>أ</b>${f.a}</div><div class="opt"><b>ب</b>${f.b}</div><div class="opt"><b>ج</b>${f.c}</div></div><span class="cta">${f.cta}</span>` },
  "story-thisorthat": { w: 1080, h: 1920, ground: "sun", fields: ["label", "question", "left", "leftEmoji", "right", "rightEmoji", "cta"],
    body: (f) => `<span class="pill">${f.label}</span><h1>${f.question}</h1><div class="duo"><div><span>${f.leftEmoji}</span>${f.left}</div><div><span>${f.rightEmoji}</span>${f.right}</div></div><span class="cta">${f.cta}</span>` },
  "story-truefalse": { w: 1080, h: 1920, ground: "sun", fields: ["label", "statement", "cta"],
    body: (f) => `<span class="pill">${f.label}</span><h1>${f.statement}</h1><div class="duo"><div><span>✓</span>صح</div><div><span>✗</span>خطأ</div></div><span class="cta">${f.cta}</span>` },
  "story-question": { w: 1080, h: 1920, ground: "bean", fields: ["label", "question"],
    body: (f) => `<span class="pill">${f.label}</span><h1>${f.question}</h1><div class="qbox"></div>` },
  "story-glossary": { w: 1080, h: 1920, ground: "bean", fields: ["label", "term", "termEn", "body", "cta"],
    body: (f) => `<span class="pill">${f.label}</span><h1 class="term"><span class="em">${f.term}</span></h1><p class="en">${f.termEn}</p><i class="bar"></i><p>${f.body}</p><span class="cta">${f.cta}</span>` },
  "feed-post": { w: 1080, h: 1350, ground: "bean", fields: ["label", "headline", "body", "cta"],
    body: (f) => `<span class="pill">${f.label}</span><h1>${f.headline}</h1><i class="bar"></i><p>${f.body}</p><span class="cta">${f.cta}</span>` },
  "x-card": { w: 1600, h: 900, ground: "bean", fields: ["label", "headline", "body"],
    body: (f) => `<span class="pill">${f.label}</span><h1>${f.headline}</h1>${f.body ? `<p>${f.body}</p>` : ""}` },
  "video-cover": { w: 1080, h: 1920, ground: "photo", fields: ["label", "headline"],
    body: (f) => `<span class="pill">${f.label}</span><h1>${f.headline}</h1>` },
};

export const BASE_CSS = `
*{box-sizing:border-box;margin:0}html,body{width:var(--w);height:var(--h);overflow:hidden}
body{font-family:'Readex Pro',sans-serif;position:relative;--u:calc(var(--w) / 100);color:#FFF4E3;background:#4A2A20}
body.sun{background:#FFC425;color:#4A2A20}
body.photo{background:#2E1C16 var(--photo) center/cover no-repeat}
body.photo::after{content:"";position:absolute;inset:auto 0 0 0;height:62%;background:linear-gradient(180deg,rgba(46,28,22,0),rgba(46,28,22,.8) 38%,rgba(46,28,22,.95))}
body.bean::before,body.sun::before{content:"";position:absolute;inset:0;opacity:.6;background-size:calc(var(--u)*42) calc(var(--u)*42);background-image:var(--beans)}
.in{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:calc(var(--u)*3.4);padding:calc(var(--u)*8) calc(var(--u)*7) calc(var(--u)*22)}
body.photo .in{justify-content:flex-end;padding-bottom:calc(var(--u)*30)}
body.wide .in{padding:calc(var(--u)*5) calc(var(--u)*8) calc(var(--u)*11);gap:calc(var(--u)*2)}
.pill{border-radius:999px;padding:calc(var(--u)*1.4) calc(var(--u)*4.6);font-weight:600;font-size:calc(var(--u)*4.6);background:#FFC425;color:#4A2A20}
body.sun .pill{background:#4A2A20;color:#FFC425}
h1{font-weight:700;line-height:1.25;font-size:calc(var(--u)*9.2)}
body.wide h1{font-size:calc(var(--u)*6.4)}body.wide .pill{font-size:calc(var(--u)*2.6);padding:calc(var(--u)*.8) calc(var(--u)*2.6)}body.wide p{font-size:calc(var(--u)*2.8)}
.em{color:#FFC425}body.sun .em{background:#4A2A20;color:#FFC425;padding:0 calc(var(--u)*2);border-radius:calc(var(--u)*1.4);-webkit-box-decoration-break:clone;box-decoration-break:clone}
h1.term{font-size:calc(var(--u)*11)}.en{direction:ltr;font-size:calc(var(--u)*4.6);opacity:.75}
p{font-weight:300;font-size:calc(var(--u)*4.6);line-height:1.6}
.bar{display:block;width:calc(var(--u)*12);height:calc(var(--u)*1);border-radius:9px;background:#FFC425}body.sun .bar{background:#4A2A20}
.cta{border:calc(var(--u)*.6) solid #FFC425;color:#FFC425;border-radius:999px;padding:calc(var(--u)*1.8) calc(var(--u)*5);font-weight:600;font-size:calc(var(--u)*4.4)}
body.sun .cta{border-color:#4A2A20;color:#4A2A20}
.opts{display:flex;flex-direction:column;gap:calc(var(--u)*2.4);width:100%}
.opt{display:flex;align-items:center;gap:calc(var(--u)*3);background:#FFF4E3;color:#4A2A20;border-radius:calc(var(--u)*4);padding:calc(var(--u)*2.6) calc(var(--u)*3.4);font-weight:600;font-size:calc(var(--u)*5.2);text-align:right}
.opt b{flex:none;width:calc(var(--u)*9);height:calc(var(--u)*9);border-radius:50%;display:grid;place-items:center;background:#4A2A20;color:#FFC425}
.duo{display:grid;grid-template-columns:1fr 1fr;gap:calc(var(--u)*3);width:100%}
.duo div{background:#FFF4E3;color:#4A2A20;border-radius:calc(var(--u)*4);padding:calc(var(--u)*5) calc(var(--u)*2);font-weight:700;font-size:calc(var(--u)*6);display:flex;flex-direction:column;gap:calc(var(--u)*1.4);align-items:center}
.duo span{font-size:calc(var(--u)*9);line-height:1}
.qbox{width:100%;height:calc(var(--u)*30);background:rgba(255,244,227,.12);border:calc(var(--u)*.5) dashed rgba(255,244,227,.45);border-radius:calc(var(--u)*4)}
.lock{position:absolute;z-index:3;bottom:calc(var(--u)*6);left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:calc(var(--u)*2.4)}
.lock img{height:calc(var(--u)*10)}.lock img.w{height:calc(var(--u)*5.6)}
body.wide .lock{bottom:calc(var(--u)*3.4)}body.wide .lock img{height:calc(var(--u)*6)}body.wide .lock img.w{height:calc(var(--u)*3.2)}
`;
export const LOCK = lock;
