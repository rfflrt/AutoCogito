import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, requestToken } from "@/lib/session";
import { endAndMaybeLock, lockNow } from "@/lib/vault";

export const dynamic = "force-dynamic";

/** End this session (the diary closes if it was the last), or every session with ?all=1. */
export async function POST(req: NextRequest) {
  if (req.nextUrl.searchParams.get("all") === "1") lockNow();
  else endAndMaybeLock(requestToken(req.headers, req.cookies.get(SESSION_COOKIE)?.value));
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
