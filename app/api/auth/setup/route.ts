import { NextResponse } from "next/server";
import { setup } from "@/lib/vault";
import { body, client, fail, withSession } from "../shared";

export const dynamic = "force-dynamic";

/** First run: encrypt the diary and its backups with a new password. */
export async function POST(req: Request) {
  const b = await body(req);
  try {
    const { token, backups } = setup(String(b.password ?? ""), client(b));
    return withSession(NextResponse.json({ ok: true, token, backups }), token);
  } catch (e) {
    return fail(e);
  }
}
