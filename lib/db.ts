import Database from "better-sqlite3";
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
  PRIMARY KEY (entry_id, para, kind, ref_id)
);
CREATE INDEX IF NOT EXISTS entry_mentions_ref ON entry_mentions(kind, ref_id);
`;

const SCHEMA_VERSION = 1;

/** Insert paragraph-level mentions for one entry (ids must already exist). */
export function writeMentions(d: Database.Database, entryId: number, body: string) {
  for (const m of parse(body).mentions) {
    const table = m.kind === "person" ? "people" : m.kind === "place" ? "places" : "tags";
    const col = m.kind === "tag" ? "name" : "key";
    d.prepare(`INSERT OR IGNORE INTO entry_mentions (entry_id, para, kind, ref_id)
      SELECT ?, ?, ?, id FROM ${table} WHERE ${col} = ?`).run(entryId, m.para, m.kind, m.key);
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

function open(): Database.Database {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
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

const g = globalThis as unknown as { __autocogitoDb?: Database.Database };
export function db(): Database.Database {
  if (!g.__autocogitoDb) g.__autocogitoDb = open();
  return g.__autocogitoDb;
}
