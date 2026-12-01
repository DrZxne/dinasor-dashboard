// Pulls a full year of posts (Zernio's longest range) into the content library, then records today's snapshot.
// Usage: npx tsx scripts/import-history.ts   (DATA_DIR=<folder> for a copy). Safe to re-run: posts are upserted.
import path from "node:path";
import fs from "node:fs";
import { openDb } from "../src/lib/db";
import { getSetting } from "../src/lib/repo";
import { zernioApi } from "../src/lib/zernio-api";
import { importLibrary, snapshotMetrics } from "../src/lib/insights";

if (fs.existsSync(".env")) process.loadEnvFile(".env");
const db = openDb(path.join(process.env.DATA_DIR ?? "./data", "dinasor.db"));
const key = getSetting(db, "zernio_api_key") ?? process.env.ZERNIO_API_KEY;
if (!key) { console.error("No Zernio key in Settings or .env"); process.exit(1); }
const z = zernioApi(key);
const now = new Date();
const before = (db.prepare("SELECT COUNT(*) n FROM library").get() as { n: number }).n;
await importLibrary(db, z, new Date(now.getTime() - 364 * 864e5).toISOString().slice(0, 10), now);
await snapshotMetrics(db, z, now);
const after = db.prepare("SELECT platform, COUNT(*) posts, SUM(views) views, MIN(published_at) since FROM library GROUP BY platform").all();
console.log(`library: ${before} → ${after.reduce((n, r) => n + Number((r as { posts: number }).posts), 0)} posts`);
console.log(after);
