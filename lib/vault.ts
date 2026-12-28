import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BACKUP_DIR, DB_PATH, closeDb, currentKey, db, isEncryptedFile, openWithKey, setKey } from "./db";
import { createSession, endAllSessions, endSession, sweepSessions } from "./session";
import { saveSchism } from "./schism";

/**
 * Locking and unlocking the diary.
 *
 * - new: the diary file is plain (or missing). Nothing opens until a password is set.
 * - locked: the file is encrypted and this process does not know the password.
 * - open: the password is in memory. It stays there while at least one session is alive;
 *   when the last one ends or times out, the connection closes and the password is dropped.
 *
 * There is no recovery: without the password the diary and its backups cannot be read.
 */
export type VaultState = "new" | "locked" | "open";
export const MIN_PASSWORD = 8;

export class VaultError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "VaultError";
  }
}

export function vaultState(): VaultState {
  if (!isEncryptedFile(DB_PATH)) return "new";
  return currentKey() ? "open" : "locked";
}

const same = (a: string, b: string) =>
  crypto.timingSafeEqual(crypto.createHash("sha256").update(a).digest(), crypto.createHash("sha256").update(b).digest());

const backupFiles = () =>
  fs.existsSync(BACKUP_DIR) ? fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(".db")).map((f) => path.join(BACKUP_DIR, f)) : [];

/** Encrypt a plain database file in place (or change the password of an encrypted one). */
function rekeyFile(file: string, from: string | null, to: string) {
  const d = openWithKey(file, from);
  try {
    if (from === null) d.exec("VACUUM"); // drop free pages first, so no deleted text survives in plain form
    d.pragma("journal_mode = DELETE"); // rekey needs a rollback journal
    d.rekey(Buffer.from(to, "utf8"));
  } finally {
    d.close();
  }
}

/** Every minute: drop timed-out sessions, and lock the diary once none are left. */
function startSweeper() {
  const g = globalThis as unknown as { __cogitoSweeper?: NodeJS.Timeout };
  if (g.__cogitoSweeper) return;
  g.__cogitoSweeper = setInterval(() => {
    if (sweepSessions() === 0 && currentKey()) lockNow();
  }, 60_000);
  g.__cogitoSweeper.unref();
}

/** Close the diary and forget the password. Every session ends. */
export function lockNow() {
  if (currentKey()) {
    try {
      saveSchism();
    } catch (e) {
      console.error("[autocogito] SCHISM snapshot before locking failed:", e);
    }
  }
  endAllSessions();
  closeDb();
  setKey(undefined);
}

/** End one session; the diary locks when it was the last. */
export function endAndMaybeLock(token: string | null) {
  endSession(token);
  if (sweepSessions() === 0) lockNow();
}

function checkStrength(password: string) {
  if (typeof password !== "string" || [...password].length < MIN_PASSWORD) {
    throw new VaultError(`The password needs at least ${MIN_PASSWORD} characters.`);
  }
}

/**
 * First run: encrypt the plain diary and every plain backup with a new password.
 * Returns a session token.
 */
export function setup(password: string, client: string): { token: string; backups: number } {
  if (vaultState() !== "new") throw new VaultError("The diary already has a password.", 409);
  checkStrength(password);

  // make sure the file exists with its schema, then let go of it
  setKey(null);
  const before = (db().prepare("SELECT count(*) n FROM entries").get() as { n: number }).n;
  closeDb();

  rekeyFile(DB_PATH, null, password);
  const check = openWithKey(DB_PATH, password);
  const after = (check.prepare("SELECT count(*) n FROM entries").get() as { n: number }).n;
  check.close();
  if (after !== before) throw new VaultError(`Encryption check failed: ${before} entries before, ${after} after.`, 500);

  let backups = 0;
  for (const f of backupFiles()) {
    if (isEncryptedFile(f)) continue;
    try {
      rekeyFile(f, null, password);
      backups++;
    } catch (e) {
      console.error(`[autocogito] could not encrypt backup ${f}:`, e);
    }
  }

  setKey(password);
  startSweeper();
  return { token: createSession(client), backups };
}

/** Check the password and open a new session. Throws VaultError(401) when it is wrong. */
export function unlock(password: string, client: string): string {
  const state = vaultState();
  if (state === "new") throw new VaultError("Set a password first.", 409);
  if (typeof password !== "string" || !password) throw new VaultError("Wrong password.", 401);
  const key = currentKey();
  if (key) {
    if (!same(password, key)) throw new VaultError("Wrong password.", 401);
  } else {
    try {
      openWithKey(DB_PATH, password).close();
    } catch {
      throw new VaultError("Wrong password.", 401);
    }
    setKey(password);
  }
  startSweeper();
  return createSession(client);
}

/**
 * Change the password of the diary and of every backup that used the old one.
 * Other sessions stay open. Returns how many backups could not be re-encrypted
 * (made with an even older password).
 */
export function changePassword(current: string, next: string): { backups: number; skipped: number } {
  const key = currentKey();
  if (!key) throw new VaultError("The diary is locked.", 401);
  if (typeof current !== "string" || !same(current, key)) throw new VaultError("The current password is wrong.", 401);
  checkStrength(next);
  closeDb();
  rekeyFile(DB_PATH, key, next);
  setKey(next);
  db(); // reopen now, so a failure shows up here and not on the next page

  let backups = 0, skipped = 0;
  for (const f of backupFiles()) {
    try {
      rekeyFile(f, isEncryptedFile(f) ? key : null, next);
      backups++;
    } catch {
      skipped++;
    }
  }
  return { backups, skipped };
}
