import path from "node:path";
import { loadConfig, type Config } from "./config";
import { openDb, type Db } from "./db";
import { sealExisting } from "./secret-box";

const g = globalThis as unknown as { __dino?: { cfg: Config; db: Db } };
export function runtime(): { cfg: Config; db: Db } {
  if (!g.__dino) {
    const cfg = loadConfig();
    g.__dino = { cfg, db: openDb(process.env.TEST_DB === "memory" ? ":memory:" : path.join(cfg.dataDir, "dinasor.db")) };
    const n = sealExisting(g.__dino.db);
    if (n) console.log(`[secret-box] encrypted ${n} saved secret(s)`);
  }
  return g.__dino;
}
