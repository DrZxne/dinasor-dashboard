import { createServer } from "node:http";
import next from "next";
import { loadConfig } from "./src/lib/config";
import { startScheduler } from "./src/lib/scheduler-entry";

const cfg = loadConfig();
const dev = process.env.NODE_ENV !== "production";
const app = next({ dev, hostname: "127.0.0.1", port: cfg.port });
const handle = app.getRequestHandler();

await app.prepare();
createServer((req, res) => handle(req, res)).listen(cfg.port, "127.0.0.1", () => {
  console.log(`Dinasor dashboard on http://127.0.0.1:${cfg.port}`);
  startScheduler();
});
