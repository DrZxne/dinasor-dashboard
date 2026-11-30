import { z } from "zod";

export class ConfigError extends Error {}

const https = z.string().url().refine((u) => u.startsWith("https://"), "must be an https URL");

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3100),
  DATA_DIR: z.string().default("./data"),
  PUBLIC_BASE_URL: https,
  PRIVATE_BASE_URL: https.optional(),
  PIN_HASH: z.string().min(3),
  SESSION_SECRET: z.string().min(16),
  IG_APP_ID: z.string().optional(),
  IG_APP_SECRET: z.string().optional(),
  X_CLIENT_ID: z.string().optional(),
  X_CLIENT_SECRET: z.string().optional(),
  ZERNIO_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
});

export type Config = {
  port: number; dataDir: string; publicBaseUrl: string; privateBaseUrl?: string;
  pinHash: string; sessionSecret: string;
  igAppId?: string; igAppSecret?: string; xClientId?: string; xClientSecret?: string;
  zernioApiKey?: string; anthropicApiKey?: string;
};

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const r = schema.safeParse(env);
  if (!r.success) {
    const msg = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new ConfigError(`Invalid configuration — ${msg}`);
  }
  const e = r.data;
  return {
    port: e.PORT, dataDir: e.DATA_DIR, publicBaseUrl: e.PUBLIC_BASE_URL.replace(/\/$/, ""),
    privateBaseUrl: e.PRIVATE_BASE_URL?.replace(/\/$/, ""), pinHash: e.PIN_HASH, sessionSecret: e.SESSION_SECRET,
    igAppId: e.IG_APP_ID, igAppSecret: e.IG_APP_SECRET, xClientId: e.X_CLIENT_ID, xClientSecret: e.X_CLIENT_SECRET,
    zernioApiKey: e.ZERNIO_API_KEY, anthropicApiKey: e.ANTHROPIC_API_KEY,
  };
}
