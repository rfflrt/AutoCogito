import { NextResponse, type NextRequest } from "next/server";

/**
 * The diary has no login: the only protection is that it is reachable from this machine alone.
 * This guard keeps it that way even if the server is started on a public interface.
 *
 * 1. Host allowlist: answer only to local host names. Blocks DNS-rebinding, where a web page
 *    points its own domain at 127.0.0.1 to read your diary through your browser.
 * 2. Cross-site writes: refuse POST/PUT/PATCH/DELETE that another site's page sent, so a
 *    malicious page cannot, say, import-replace your archive with a hidden form.
 *
 * Extra host names (e.g. a LAN name you trust) can be allowed with AUTOCOGITO_HOSTS=name1,name2.
 */
const LOCAL = ["localhost", "127.0.0.1", "[::1]", "::1"];
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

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
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg).*)"],
};
