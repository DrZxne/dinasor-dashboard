// Creates the first admin, or recovers access if every admin is locked out. Run on the PC that hosts the dashboard:
//   npm run add-admin
// An existing name gets a new PIN and becomes an active admin. ADMIN_NAME / ADMIN_PIN env vars skip the prompts (setup.ps1).
import path from "node:path";
import readline from "node:readline/promises";
import { openDb } from "../src/lib/db";
import { createAdmin } from "../src/lib/users";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const name = (process.env.ADMIN_NAME ?? (await rl.question("Name: "))).trim();
const pin = (process.env.ADMIN_PIN ?? (await rl.question("PIN (4-8 digits): "))).trim();
rl.close();
const db = openDb(path.join(process.env.DATA_DIR ?? "./data", "dinasor.db"));
try {
  const u = createAdmin(db, name, pin);
  console.log(`OK: ${u.name} is an admin. Sign in with this name and PIN.`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
