import path from "node:path";
import { loadConfig, type Config } from "./config";
import { openDb, type Db } from "./db";

const g = globalThis as unknown as { __dino?: { cfg: Config; db: Db } };
export function runtime(): { cfg: Config; db: Db } {
  if (!g.__dino) {
    const cfg = loadConfig();
    g.__dino = { cfg, db: openDb(process.env.TEST_DB === "memory" ? ":memory:" : path.join(cfg.dataDir, "dinasor.db")) };
  }
  return g.__dino;
}
