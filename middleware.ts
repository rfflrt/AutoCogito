import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, checkSession, requestToken } from "@/lib/session";

/**
 * Two layers. The diary is reachable from this machine alone, and even then it opens only
 * with the password (lib/vault.ts): every request needs a live unlock session.
 *
 * 1. Host allowlist: answer only to local host names. Blocks DNS-rebinding, where a web page
 *    points its own domain at 127.0.0.1 to read your diary through your browser.
 * 2. Cross-site writes: refuse POST/PUT/PATCH/DELETE that another site's page sent, so a
 *    malicious page cannot, say, import-replace your archive with a hidden form.
 *
 * 3. Session: without one, pages go to /unlock and the API answers 401. Open without one:
 *    the unlock screen, the unlock calls, and /api/schism (verdicts only, for the desktop widget).
 *
 * Extra host names (e.g. a LAN name you trust) can be allowed with AUTOCOGITO_HOSTS=name1,name2.
 */
const LOCAL = ["localhost", "127.0.0.1", "[::1]", "::1"];
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
const OPEN = new Set(["/unlock", "/api/auth", "/api/auth/setup", "/api/auth/unlock", "/api/auth/lock", "/api/schism"]);

const deny = (why: string) => new NextResponse(`Forbidden: ${why}`, { status: 403 });
const hostname = (h: string) => (h.startsWith("[") ? h.slice(0, h.indexOf("]") + 1) : h.replace(/:\d+$/, ""));

export function middleware(req: NextRequest) {
  const allowed = [...LOCAL, ...(process.env.AUTOCOGITO_HOSTS?.split(",").map((s) => s.trim()).filter(Boolean) ?? [])];
  const host = req.headers.get("host") ?? "";
  if (!allowed.includes(hostname(host))) return deny("unknown host");

  if (req.nextUrl.pathname.startsWith("/api/") && !SAFE.has(req.method)) {
    const site = req.headers.get("sec-fetch-site");
    if (site === "cross-site" || site === "same-site") return deny("cross-site request");
    const origin = req.headers.get("origin");
    if (origin) {
      try {
        if (new URL(origin).host !== host) return deny("cross-origin request");
      } catch {
        return deny("bad origin");
      }
    }
  }

  const path = req.nextUrl.pathname;
  if (OPEN.has(path)) return NextResponse.next();
  if (checkSession(requestToken(req.headers, req.cookies.get(SESSION_COOKIE)?.value))) return NextResponse.next();
  if (path.startsWith("/api/")) return NextResponse.json({ error: "The diary is locked", locked: true }, { status: 401 });
  // on the host name you came in on (already checked above): the cookie is per host name
  const to = new URL(path === "/" ? "/unlock" : `/unlock?next=${encodeURIComponent(path + req.nextUrl.search)}`, `${req.nextUrl.protocol}//${host}`);
  return NextResponse.redirect(to);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg).*)"],
  // the session store lives in this process's memory, which the Edge runtime cannot see
  runtime: "nodejs",
};
