// Connecting Snapchat through bundle.social: check the key, pick (or create) the team, Snapchat login link, save the account.
import type { Db } from "./db";
import { getSetting, setSetting, saveAccount, getAccount } from "./repo";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";
import { bundleClient } from "../publish/bundle";

type Team = { id: string; name: string };
type SnapAccount = { id?: string; username?: string | null; displayName?: string | null };

/** Checks the key, picks the first team (creates "Dinasor" if there is none), saves both. Returns the Snapchat handle if already linked. */
export async function connectBundle(db: Db, apiKey: string, by: User, fetchFn: typeof fetch = fetch): Promise<{ teamId: string; snapchat: string | null }> {
  requireRole(by, "admin");
  const call = bundleClient(apiKey, fetchFn);
  const teams = await call<{ items?: Team[] }>("/api/v1/team/?limit=50");
  const team = teams.items?.[0] ?? (await call<Team>("/api/v1/team/", { method: "POST", json: { name: "Dinasor" } }));
  if (!team?.id) throw new Error("bundle.social: no team found or created");
  setSetting(db, "bundle_api_key", apiKey);
  setSetting(db, "bundle_team_id", team.id);
  logActivity(db, by.id, "connect.bundle", null, { team: team.name });
  return { teamId: team.id, snapchat: await refreshSnapchat(db, fetchFn) };
}

/** bundle.social login link for Snapchat; Snapchat sends the person back to `redirectUrl`. */
export async function snapchatConnectUrl(db: Db, redirectUrl: string, by: User, fetchFn: typeof fetch = fetch): Promise<string> {
  requireRole(by, "admin");
  const key = getSetting(db, "bundle_api_key"), teamId = getSetting(db, "bundle_team_id");
  if (!key || !teamId) throw new Error("Add the bundle.social key first");
  const r = await bundleClient(key, fetchFn)<{ url?: string }>("/api/v1/social-account/connect", { method: "POST", json: { type: "SNAPCHAT", teamId, redirectUrl, snapchatConnectionMethod: "PERSONAL" } });
  if (!r.url) throw new Error("bundle.social returned no login link");
  return r.url;
}

/** Saves the linked Snapchat account (or returns null when none is linked yet). */
export async function refreshSnapchat(db: Db, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const key = getSetting(db, "bundle_api_key"), teamId = getSetting(db, "bundle_team_id");
  if (!key || !teamId) return null;
  let a: SnapAccount;
  try { a = await bundleClient(key, fetchFn)<SnapAccount>(`/api/v1/social-account/by-type?type=SNAPCHAT&teamId=${encodeURIComponent(teamId)}`); }
  catch (e) { if ((e as { status?: number }).status === 404) return null; throw e; }
  if (!a?.id) return null;
  const handle = a.username ?? a.displayName ?? "Snapchat";
  saveAccount(db, { platform: "snapchat", handle, token: { via: "bundle", teamId, accountId: a.id }, status: "connected" });
  return handle;
}

export const snapchatViaBundle = (db: Db) => (getAccount(db, "snapchat")?.token as { via?: string } | undefined)?.via === "bundle";
