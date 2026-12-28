import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { VaultError } from "@/lib/vault";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? b : {};
  } catch {
    return {};
  }
}

export const client = (b: Record<string, unknown>) => (b.client === "tui" ? "tui" : "web");

/** A session cookie: no expiry, so the browser forgets it when it closes. */
export function withSession(res: NextResponse, token: string) {
  res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "strict", path: "/" });
  return res;
}

export function fail(e: unknown) {
  if (e instanceof VaultError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error("[autocogito] auth:", e);
  return NextResponse.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 });
}
