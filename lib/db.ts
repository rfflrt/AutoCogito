import Database from "better-sqlite3-multiple-ciphers";
import fs from "node:fs";
import path from "node:path";
import { parse } from "./parser";

export const DB_PATH = process.env.DIARY_DB
  ? path.resolve(process.env.DIARY_DB)
  : path.join(process.cwd(), "data", "diary.db");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS entries_date ON entries(date);

CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(
  body, content='entries', content_rowid='id', tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS entries_ai AFTER INSERT ON entries BEGIN
  INSERT INTO entries_fts(rowid, body) VALUES (new.id, new.body);
END;
CREATE TRIGGER IF NOT EXISTS entries_ad AFTER DELETE ON entries BEGIN
  INSERT INTO entries_fts(entries_fts, rowid, body) VALUES ('delete', old.id, old.body);
END;
CREATE TRIGGER IF NOT EXISTS entries_au AFTER UPDATE ON entries BEGIN
  INSERT INTO entries_fts(entries_fts, rowid, body) VALUES ('delete', old.id, old.body);
  INSERT INTO entries_fts(rowid, body) VALUES (new.id, new.body);
END;

CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS places (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  lat REAL,
  lng REAL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS entry_people (
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  seen INTEGER NOT NULL DEFAULT 1, -- 1 = @Name (you were with them), 0 = only ~Name (mentioned)
  PRIMARY KEY (entry_id, person_id)
);
CREATE TABLE IF NOT EXISTS entry_places (
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  place_id INTEGER NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, place_id)
);
CREATE TABLE IF NOT EXISTS entry_tags (
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, tag_id)
);
CREATE TABLE IF NOT EXISTS metric_defs (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'number', -- number | rating | text
  min REAL,
  max REAL,
  higher_is_better INTEGER NOT NULL DEFAULT 1,
  pinned INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 100
);
CREATE TABLE IF NOT EXISTS metric_values (
  id INTEGER PRIMARY KEY,
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  key TEXT NOT NULL,
  value REAL,
  text TEXT
);
CREATE INDEX IF NOT EXISTS metric_values_key_date ON metric_values(key, date);
CREATE TABLE IF NOT EXISTS habit_logs (
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  done INTEGER NOT NULL,
  PRIMARY KEY (entry_id, name)
);
CREATE INDEX IF NOT EXISTS habit_logs_date ON habit_logs(date);

-- where each person/place/tag appears, by paragraph; links are made within a paragraph
CREATE TABLE IF NOT EXISTS entry_mentions (
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  para INTEGER NOT NULL,
  kind TEXT NOT NULL, -- person | place | tag
  ref_id INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 1, -- 0 = a person only cited with ~Name in this paragraph
  PRIMARY KEY (entry_id, para, kind, ref_id)
);
CREATE INDEX IF NOT EXISTS entry_mentions_ref ON entry_mentions(kind, ref_id);

-- named groups of entries ("Kyoto trip"): hand-picked entries, plus every entry in an optional date range
CREATE TABLE IF NOT EXISTS collections (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  date_from TEXT,
  date_to TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS collection_entries (
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  PRIMARY KEY (collection_id, entry_id)
);
`;

const SCHEMA_VERSION = 4;

/** Insert paragraph-level mentions for one entry (ids must already exist). */
export function writeMentions(d: Database.Database, entryId: number, body: string) {
  for (const m of parse(body).mentions) {
    const table = m.kind === "person" ? "people" : m.kind === "place" ? "places" : "tags";
    const col = m.kind === "tag" ? "name" : "key";
    d.prepare(`INSERT OR IGNORE INTO entry_mentions (entry_id, para, kind, ref_id, seen)
      SELECT ?, ?, ?, id, ? FROM ${table} WHERE ${col} = ?`).run(entryId, m.para, m.kind, m.seen ? 1 : 0, m.key);
  }
}

export function migrate(d: Database.Database) {
  const v = d.pragma("user_version", { simple: true }) as number;
  if (v < 1) {
    // backfill paragraph mentions for diaries created before v1
    d.transaction(() => {
      d.exec("DELETE FROM entry_mentions");
      for (const e of d.prepare("SELECT id, body FROM entries").all() as { id: number; body: string }[]) {
        writeMentions(d, e.id, e.body);
      }
    })();
  }
  if (v < 2) {
    // v2: optional per-metric target ("at least" when higher is better, otherwise "at most")
    const cols = d.prepare("PRAGMA table_info(metric_defs)").all() as { name: string }[];
    if (!cols.some((c) => c.name === "target")) d.exec("ALTER TABLE metric_defs ADD COLUMN target REAL");
  }
  if (v < 3) {
    // v3: entry_people.seen separates "was with them" (@Name) from "only mentioned" (~Name).
    // Every existing link is an @ mention, so the default of 1 is already right.
    const cols = d.prepare("PRAGMA table_info(entry_people)").all() as { name: string }[];
    if (!cols.some((c) => c.name === "seen")) d.exec("ALTER TABLE entry_people ADD COLUMN seen INTEGER NOT NULL DEFAULT 1");
  }
  if (v < 4) {
    // v4: entry_mentions.seen, so the graph can tell "together" links from mention-only ones
    const cols = d.prepare("PRAGMA table_info(entry_mentions)").all() as { name: string }[];
    if (!cols.some((c) => c.name === "seen")) d.exec("ALTER TABLE entry_mentions ADD COLUMN seen INTEGER NOT NULL DEFAULT 1");
    d.transaction(() => {
      d.exec("DELETE FROM entry_mentions");
      for (const e of d.prepare("SELECT id, body FROM entries").all() as { id: number; body: string }[]) {
        writeMentions(d, e.id, e.body);
      }
    })();
  }
  if (v < SCHEMA_VERSION) d.pragma(`user_version = ${SCHEMA_VERSION}`);
}

export const DEFAULT_METRICS: {
  key: string; label: string; unit: string; type: "number" | "rating" | "text";
  min?: number; max?: number; higher_is_better?: 0 | 1; pinned?: 0 | 1;
}[] = [
  { key: "mood", label: "Mood", unit: "/10", type: "rating", min: 1, max: 10, pinned: 1 },
  { key: "energy", label: "Energy", unit: "/10", type: "rating", min: 1, max: 10, pinned: 1 },
  { key: "stress", label: "Stress", unit: "/10", type: "rating", min: 1, max: 10, higher_is_better: 0 },
  { key: "sleep", label: "Sleep", unit: "h", type: "number", min: 0, max: 14, pinned: 1 },
  { key: "sleepq", label: "Sleep quality", unit: "/5", type: "rating", min: 1, max: 5 },
  { key: "steps", label: "Steps", unit: "", type: "number", min: 0, pinned: 1 },
  { key: "workout", label: "Workout", unit: "min", type: "number", min: 0 },
  { key: "weight", label: "Weight", unit: "kg", type: "number", higher_is_better: 0 },
  { key: "water", label: "Water", unit: "L", type: "number", min: 0 },
  { key: "focus", label: "Focus", unit: "h", type: "number", min: 0 },
  { key: "screen", label: "Screen time", unit: "h", type: "number", min: 0, higher_is_better: 0 },
  { key: "spent", label: "Spent", unit: "€", type: "number", min: 0, higher_is_better: 0 },
];

/* ---------------------------------------------------------- encryption */

/**
 * The diary file is encrypted as a whole (SQLCipher 4: AES-256, PBKDF2-SHA512 with 256k rounds),
 * so the search index, people, metrics and the WAL are unreadable too. The password lives only
 * in this process's memory while the diary is unlocked: see lib/vault.ts.
 * Any SQLCipher 4 tool can open the file with the same password, for recovery.
 */
export class LockedError extends Error {
  constructor() {
    super("The diary is locked");
    this.name = "LockedError";
  }
}

const PLAIN_HEADER = "SQLite format 3\0";

/** True when the file exists and is not a plain SQLite database. */
export function isEncryptedFile(file: string): boolean {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(16);
    const n = fs.readSync(fd, buf, 0, 16, 0);
    return n > 0 && buf.toString("latin1") !== PLAIN_HEADER;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/** Open a database file with the cipher settings and, if given, the password. Throws if the password is wrong. */
export function openWithKey(file: string, password: string | null, opts?: Database.Options): Database.Database {
  const d = new Database(file, opts);
  try {
    d.pragma("cipher = 'sqlcipher'");
    d.pragma("legacy = 4");
    if (password !== null) d.key(Buffer.from(password, "utf8"));
    d.prepare("SELECT count(*) FROM sqlite_master").get(); // a wrong key fails here, not later
    return d;
  } catch (e) {
    d.close();
    throw e;
  }
}

const g = globalThis as unknown as { __autocogitoDb?: Database.Database; __autocogitoKey?: string | null };

/** The password the diary is open with, or null for a plain (not yet encrypted) diary. */
export function currentKey(): string | null | undefined {
  return g.__autocogitoKey;
}

/** Remember the password for this process, closing any connection opened with another one. */
export function setKey(password: string | null | undefined) {
  if (g.__autocogitoDb && g.__autocogitoKey !== password) closeDb();
  g.__autocogitoKey = password;
}

export function closeDb() {
  if (!g.__autocogitoDb) return;
  try {
    g.__autocogitoDb.pragma("wal_checkpoint(TRUNCATE)");
  } catch { /* best effort */ }
  g.__autocogitoDb.close();
  g.__autocogitoDb = undefined;
}

function open(): Database.Database {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const encrypted = isEncryptedFile(DB_PATH);
  if (encrypted && !g.__autocogitoKey) throw new LockedError();
  const db = openWithKey(DB_PATH, encrypted ? g.__autocogitoKey! : null);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  migrate(db);
  const ins = db.prepare(
    `INSERT OR IGNORE INTO metric_defs (key,label,unit,type,min,max,higher_is_better,pinned,sort)
     VALUES (@key,@label,@unit,@type,@min,@max,@higher_is_better,@pinned,@sort)`,
  );
  DEFAULT_METRICS.forEach((m, i) =>
    ins.run({ min: null, max: null, higher_is_better: 1, pinned: 0, ...m, sort: i }),
  );
  return db;
}

/** The diary connection. Throws LockedError when the file is encrypted and no password is set. */
export function db(): Database.Database {
  if (!g.__autocogitoDb) g.__autocogitoDb = open();
  return g.__autocogitoDb;
}

/* ------------------------------------------------------------- backups */

export const BACKUP_DIR = path.join(path.dirname(DB_PATH), "backups");
const BASE = path.basename(DB_PATH, path.extname(DB_PATH));
const KEEP_DAILY = 14;
const KEEP_PRE_IMPORT = 5;

const ymdLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function prune(prefix: string, keep: number) {
  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith(prefix) && f.endsWith(".db")).sort();
  for (const f of files.slice(0, Math.max(0, files.length - keep))) fs.rmSync(path.join(BACKUP_DIR, f), { force: true });
}

/**
 * Snapshot the diary once per day, before the first change of that day, so a bad edit or import
 * can always be rolled back to the start of the day. Synchronous copy via VACUUM INTO: consistent
 * and finished before the write that triggered it.
 */
export function ensureDailyBackup() {
  if (process.env.AUTOCOGITO_NO_BACKUP) return;
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const target = path.join(BACKUP_DIR, `${BASE}-${ymdLocal()}.db`);
    if (fs.existsSync(target)) return;
    db().prepare("VACUUM INTO ?").run(target);
    prune(`${BASE}-2`, KEEP_DAILY);
  } catch (e) {
    console.error("[autocogito] daily backup failed:", e);
  }
}

/** Snapshot taken right before a destructive import. Throws if it cannot be made. */
export function preImportBackup(): string {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  // two imports in the same second must not collide (VACUUM INTO refuses to overwrite)
  let target = path.join(BACKUP_DIR, `${BASE}-pre-import-${stamp}.db`);
  for (let i = 2; fs.existsSync(target); i++) target = path.join(BACKUP_DIR, `${BASE}-pre-import-${stamp}-${i}.db`);
  db().prepare("VACUUM INTO ?").run(target);
  prune(`${BASE}-pre-import-`, KEEP_PRE_IMPORT);
  return target;
}

export function listBackups(): { file: string; size: number; kind: "daily" | "pre-import" }[] {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith(`${BASE}-`) && f.endsWith(".db"))
    .sort()
    .reverse()
    .map((f) => ({ file: f, size: fs.statSync(path.join(BACKUP_DIR, f)).size, kind: f.includes("pre-import") ? "pre-import" as const : "daily" as const }));
}
