import { runtime } from "./runtime";
import { getCred } from "./connect";
import { claudeAi } from "./ai";
import { zernioApi } from "./zernio-api";

/** Zernio and Claude clients from the saved keys (Settings first, then .env). Either may be null. */
export function services() {
  const { db, cfg } = runtime();
  const zk = getCred(db, cfg, "zernio_api_key");
  return { db, cfg, z: zk ? zernioApi(zk) : null, ai: claudeAi(getCred(db, cfg, "anthropic_api_key")) };
}

/** Domain errors become JSON with their message; anything else a 400 with its message. */
export async function asJson<T>(fn: () => Promise<T> | T, onError: (e: unknown) => Response): Promise<Response> {
  try { return Response.json(await fn()); } catch (e) { return onError(e); }
}
