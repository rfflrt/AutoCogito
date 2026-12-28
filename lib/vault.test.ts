import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// isolated throwaway diary with one plain backup next to it
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "autocogito-vault-"));
process.env.DIARY_DB = path.join(dir, "test.db");
process.env.AUTOCOGITO_NO_BACKUP = "1";

type Mods = { db: typeof import("./db"); vault: typeof import("./vault"); repo: typeof import("./repo"); session: typeof import("./session") };
let m: Mods;
const plain = (f: string) => fs.readFileSync(f).subarray(0, 15).toString("latin1") === "SQLite format 3";

beforeAll(async () => {
  m = { db: await import("./db"), vault: await import("./vault"), repo: await import("./repo"), session: await import("./session") };
  m.repo.saveEntry({ date: "2026-01-10", body: "Coffee with @Ana, a secret. mood:8" });
  fs.mkdirSync(m.db.BACKUP_DIR, { recursive: true });
  m.db.db().prepare("VACUUM INTO ?").run(path.join(m.db.BACKUP_DIR, "test-2026-01-10.db"));
});
afterAll(() => {
  m.vault.lockNow();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("vault", () => {
  it("starts as new and refuses a short password", () => {
    expect(m.vault.vaultState()).toBe("new");
    expect(() => m.vault.setup("short", "web")).toThrow(/at least/);
  });

  it("encrypts the diary and its backups on setup", () => {
    const { token, backups } = m.vault.setup("a long password", "web");
    expect(backups).toBe(1);
    expect(m.session.checkSession(token)).toBe(true);
    expect(m.vault.vaultState()).toBe("open");
    expect(plain(m.db.DB_PATH)).toBe(false);
    expect(fs.readFileSync(m.db.DB_PATH).includes("secret")).toBe(false);
    expect(plain(path.join(m.db.BACKUP_DIR, "test-2026-01-10.db"))).toBe(false);
    expect(m.repo.totals().entries).toBe(1);
    expect(() => m.vault.setup("again and again", "web")).toThrow(/already/);
  });

  it("locks when the last session ends, and the diary cannot be read until unlocked", () => {
    const other = m.vault.unlock("a long password", "tui");
    m.vault.endAndMaybeLock(other);
    expect(m.vault.vaultState()).toBe("open"); // the setup session is still alive
    m.vault.lockNow();
    expect(m.vault.vaultState()).toBe("locked");
    expect(() => m.db.db()).toThrow(m.db.LockedError);
    expect(() => m.vault.unlock("wrong password", "web")).toThrow(/Wrong/);
    const t = m.vault.unlock("a long password", "web");
    expect(m.session.checkSession(t)).toBe(true);
    expect(m.repo.totals().entries).toBe(1);
  });

  it("an open diary still checks the password of a new session", () => {
    expect(() => m.vault.unlock("not the password", "web")).toThrow(/Wrong/);
  });

  it("changes the password of the diary and its backups", () => {
    expect(() => m.vault.changePassword("wrong", "a newer password")).toThrow(/current/);
    expect(m.vault.changePassword("a long password", "a newer password")).toEqual({ backups: 1, skipped: 0 });
    expect(m.repo.totals().entries).toBe(1);
    m.vault.lockNow();
    expect(() => m.vault.unlock("a long password", "web")).toThrow(/Wrong/);
    m.vault.unlock("a newer password", "web");
    const b = m.db.openWithKey(path.join(m.db.BACKUP_DIR, "test-2026-01-10.db"), "a newer password", { readonly: true });
    expect((b.prepare("SELECT count(*) n FROM entries").get() as { n: number }).n).toBe(1);
    b.close();
  });
});
