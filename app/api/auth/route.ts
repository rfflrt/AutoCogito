import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, checkSession, requestToken } from "@/lib/session";
import { MIN_PASSWORD, vaultState } from "@/lib/vault";

export const dynamic = "force-dynamic";

/** Whether the diary has a password yet, whether it is open, and whether this request has a session. */
export async function GET(req: NextRequest) {
  const session = checkSession(requestToken(req.headers, req.cookies.get(SESSION_COOKIE)?.value));
  return NextResponse.json({ state: vaultState(), session, minPassword: MIN_PASSWORD });
}
