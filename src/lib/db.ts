import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export type Db = DatabaseSync;

const MIGRATIONS = [
  `CREATE TABLE accounts(platform TEXT PRIMARY KEY, handle TEXT, token_json TEXT NOT NULL, status TEXT NOT NULL, updated_at TEXT NOT NULL);
   CREATE TABLE media(id TEXT PRIMARY KEY, path TEXT NOT NULL, mime TEXT NOT NULL, width INTEGER, height INTEGER, created_at TEXT NOT NULL);
   CREATE TABLE posts(id TEXT PRIMARY KEY, kind TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', scheduled_at TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE TABLE post_media(post_id TEXT NOT NULL, media_id TEXT NOT NULL, position INTEGER NOT NULL, PRIMARY KEY(post_id, position));
   CREATE TABLE post_targets(post_id TEXT NOT NULL, platform TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
     next_attempt_at TEXT, remote_id TEXT, error TEXT, PRIMARY KEY(post_id, platform));
   CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE INDEX posts_sched ON posts(scheduled_at);`,
  // 2: team use (people, roles, invites, activity, who-columns on posts)
  `CREATE TABLE users(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, role TEXT NOT NULL, pin_hash TEXT,
     status TEXT NOT NULL, epoch INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, created_by TEXT);
   CREATE TABLE invites(code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT);
   CREATE TABLE activity(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_id TEXT, action TEXT NOT NULL,
     subject_type TEXT, subject_id TEXT, details_json TEXT);
   CREATE INDEX activity_at ON activity(at);
   ALTER TABLE posts ADD COLUMN created_by TEXT;
   ALTER TABLE posts ADD COLUMN updated_by TEXT;
   ALTER TABLE posts ADD COLUMN approved_by TEXT;
   ALTER TABLE posts ADD COLUMN version INTEGER NOT NULL DEFAULT 1;`,
  // 3: inbox, what's new, metrics, content library, plans, push
  `CREATE TABLE inbox(id TEXT PRIMARY KEY, kind TEXT NOT NULL, platform TEXT NOT NULL, account_id TEXT NOT NULL, post_id TEXT, comment_id TEXT,
     conversation_id TEXT, author TEXT, author_name TEXT, text TEXT NOT NULL, post_caption TEXT, permalink TEXT, created_at TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'new', draft TEXT, action TEXT, category TEXT, reason TEXT, reply TEXT, replied_by TEXT, replied_at TEXT, error TEXT);
   CREATE INDEX inbox_status ON inbox(status, created_at);
   CREATE TABLE whats_new(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, line TEXT NOT NULL, type TEXT, cafe TEXT, city TEXT,
     start_date TEXT, end_date TEXT, summary TEXT, created_by TEXT, archived INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE metrics_daily(day TEXT NOT NULL, platform TEXT NOT NULL, followers INTEGER, views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER,
     PRIMARY KEY(day, platform));
   CREATE TABLE library(remote_id TEXT PRIMARY KEY, platform TEXT NOT NULL, published_at TEXT, caption TEXT, permalink TEXT,
     views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, saves INTEGER, tags TEXT, updated_at TEXT);
   CREATE TABLE plans(id INTEGER PRIMARY KEY AUTOINCREMENT, week_start TEXT NOT NULL, created_at TEXT NOT NULL, items TEXT NOT NULL, note TEXT);
   CREATE TABLE reports(id INTEGER PRIMARY KEY AUTOINCREMENT, week_start TEXT NOT NULL, created_at TEXT NOT NULL, body TEXT NOT NULL);
   CREATE TABLE push_subs(endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, sub TEXT NOT NULL, created_at TEXT NOT NULL);`,
  // 4: thumbnails for inbox context and the library
  `ALTER TABLE inbox ADD COLUMN post_picture TEXT;
   ALTER TABLE library ADD COLUMN thumbnail TEXT;
   ALTER TABLE library ADD COLUMN media_type TEXT;`,
  // 5: Sprout-style team features: inbox assign/tags/collision, saved replies, tasks, calendar notes, campaigns, asset names
  `ALTER TABLE inbox ADD COLUMN assignee TEXT;
   ALTER TABLE inbox ADD COLUMN tags TEXT;
   CREATE TABLE replying(item_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, until TEXT NOT NULL);
   CREATE TABLE saved_replies(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL, created_by TEXT, created_at TEXT NOT NULL);
   CREATE TABLE tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, note TEXT, assignee TEXT, due TEXT, status TEXT NOT NULL DEFAULT 'open',
     subject_type TEXT, subject_id TEXT, created_by TEXT, created_at TEXT NOT NULL, done_at TEXT, done_by TEXT);
   CREATE INDEX tasks_status ON tasks(status, due);
   CREATE TABLE cal_notes(id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, text TEXT NOT NULL, created_by TEXT, created_at TEXT NOT NULL);
   CREATE INDEX cal_notes_day ON cal_notes(day);
   CREATE TABLE campaigns(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, color TEXT NOT NULL, start_day TEXT, end_day TEXT, goal TEXT,
     archived INTEGER NOT NULL DEFAULT 0, created_by TEXT, created_at TEXT NOT NULL);
   ALTER TABLE posts ADD COLUMN campaign_id INTEGER;
   ALTER TABLE library ADD COLUMN campaign_id INTEGER;
   ALTER TABLE media ADD COLUMN name TEXT;
   ALTER TABLE media ADD COLUMN tags TEXT;`,
  // 6: WhatsApp customer service: per-chat bot/human mode; draft claims so two syncs never answer twice
  `CREATE TABLE wa_chats(conversation_id TEXT PRIMARY KEY, mode TEXT NOT NULL DEFAULT 'bot', by_user TEXT, since TEXT, reason TEXT, handoff_sent_at TEXT);
   ALTER TABLE inbox ADD COLUMN claimed_at TEXT;`,
  // 7: lifetime totals per daily snapshot (views gained between two days)
  `ALTER TABLE metrics_daily ADD COLUMN total_views INTEGER;
   ALTER TABLE metrics_daily ADD COLUMN total_posts INTEGER;`,
  // 8: account-level numbers per day from TikTok/Instagram (views received that day, old posts included),
  //    and Instagram's unique reach per period (people can't be added up across days)
  `CREATE TABLE account_daily(day TEXT NOT NULL, platform TEXT NOT NULL, views INTEGER, reach INTEGER, profile_views INTEGER, updated_at TEXT,
     PRIMARY KEY(day, platform));
   CREATE TABLE reach_cache(platform TEXT NOT NULL, from_day TEXT NOT NULL, to_day TEXT NOT NULL, reach INTEGER NOT NULL, fetched_at TEXT NOT NULL,
     PRIMARY KEY(platform, from_day, to_day));`,
  // 9: comment actions from the inbox (like, hide, pin) and on-demand AI drafts
  `ALTER TABLE inbox ADD COLUMN liked INTEGER;
   ALTER TABLE inbox ADD COLUMN hidden INTEGER;
   ALTER TABLE inbox ADD COLUMN pinned INTEGER;`,
  // 10: partner cafés, synced from the team's Google Sheet; logo, city and Instagram handle can be filled in here
  `CREATE TABLE cafes(id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, city TEXT, instagram TEXT, logo_media_id TEXT,
     active INTEGER NOT NULL DEFAULT 1, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, sheet_order INTEGER);`,
];

export function openDb(file: string): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  if (file !== ":memory:") db.exec("PRAGMA journal_mode=WAL;");
  db.exec("PRAGMA foreign_keys=ON;");
  const v = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.exec("BEGIN"); db.exec(MIGRATIONS[i]); db.exec(`PRAGMA user_version=${i + 1}`); db.exec("COMMIT");
  }
  return db;
}
