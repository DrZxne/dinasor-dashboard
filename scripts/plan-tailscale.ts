// Usage: npx tsx scripts/plan-tailscale.ts <file with `tailscale serve status --json` output>
// Prints Dinasor's port plan as JSON (used by setup.ps1). Refuses to guess if the status can't be read.
import fs from "node:fs";
import { planTailscale } from "../src/lib/tailscale-plan";

const file = process.argv[2];
let status: unknown;
try {
  const raw = fs.readFileSync(file, "utf8").replace(/^﻿/, "").trim();
  status = raw ? JSON.parse(raw) : {}; // empty output = nothing served yet
} catch (e) {
  console.log(JSON.stringify({ error: `Could not read Tailscale status (${(e as Error).message})` }));
  process.exit(0);
}
console.log(JSON.stringify(planTailscale(status, Number(process.env.PORT ?? 3100))));
