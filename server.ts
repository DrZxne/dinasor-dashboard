import fs from "node:fs";
import { createServer } from "node:http";

// Load .env before anything reads config (Next would load it too, but only after loadConfig runs).
if (fs.existsSync(".env")) process.loadEnvFile(".env");
if (process.argv.includes("--prod")) (process.env as Record<string, string>).NODE_ENV = "production";

const { default: next } = await import("next");
const { loadConfig } = await import("./src/lib/config");
const { startScheduler } = await import("./src/lib/scheduler-entry");

const cfg = loadConfig();
const dev = process.env.NODE_ENV !== "production";
const app = next({ dev, hostname: "127.0.0.1", port: cfg.port });
const handle = app.getRequestHandler();

await app.prepare();
createServer((req, res) => handle(req, res)).listen(cfg.port, "127.0.0.1", () => {
  console.log(`${new Date().toISOString()} Dinasor dashboard on http://127.0.0.1:${cfg.port} (${dev ? "dev" : "production"})`);
  // DINO_NO_SCHEDULER=1 for demo/review servers: never publish from a copy.
  if (process.env.DINO_NO_SCHEDULER !== "1") startScheduler();
});
