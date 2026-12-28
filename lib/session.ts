import crypto from "node:crypto";

/**
 * Unlock sessions, one per browser session or TUI run, kept in this process's memory only:
 * a server restart ends them all and the diary has to be unlocked again.
 * The browser gets the token as a session cookie (gone when the browser closes);
 * the TUI sends it as `Authorization: Bearer <token>`.
 * Only a hash of each token is stored.
 */
export const SESSION_COOKIE = "cogito_session";
export const IDLE_MS = 2 * 60 * 60 * 1000; // two hours without a request
export const MAX_MS = 24 * 60 * 60 * 1000; // a day at most, however busy

interface Session { created: number; seen: number; client: string }

const g = globalThis as unknown as { __cogitoSessions?: Map<string, Session> };
const store = () => (g.__cogitoSessions ??= new Map());
const hash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
const expired = (s: Session, now: number) => now - s.seen > IDLE_MS || now - s.created > MAX_MS;

export function createSession(client: string): string {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = Date.now();
  store().set(hash(token), { created: now, seen: now, client });
  return token;
}

/** True if the token belongs to a live session; counts as activity. */
export function checkSession(token: string | null | undefined): boolean {
  if (!token) return false;
  const h = hash(token);
  const s = store().get(h);
  if (!s) return false;
  const now = Date.now();
  if (expired(s, now)) {
    store().delete(h);
    return false;
  }
  s.seen = now;
  return true;
}

export function endSession(token: string | null | undefined) {
  if (token) store().delete(hash(token));
}

export function endAllSessions() {
  store().clear();
}

/** Drop expired sessions; returns how many are left. */
export function sweepSessions(): number {
  const now = Date.now();
  for (const [h, s] of store()) if (expired(s, now)) store().delete(h);
  return store().size;
}

/** The session token a request carries: bearer header first, then the cookie. */
export function requestToken(headers: Headers, cookie: string | undefined): string | null {
  const auth = headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim() || null;
  return cookie ?? null;
}
