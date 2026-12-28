import { NextResponse } from "next/server";
import { VaultError, unlock } from "@/lib/vault";
import { body, client, fail, sleep, withSession } from "../shared";

export const dynamic = "force-dynamic";

/** Open a session with the password. A wrong password costs a second, to slow down guessing. */
export async function POST(req: Request) {
  const b = await body(req);
  try {
    const token = unlock(String(b.password ?? ""), client(b));
    return withSession(NextResponse.json({ ok: true, token }), token);
  } catch (e) {
    if (e instanceof VaultError && e.status === 401) await sleep(1000);
    return fail(e);
  }
}
