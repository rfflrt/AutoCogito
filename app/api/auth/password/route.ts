import { NextResponse } from "next/server";
import { changePassword } from "@/lib/vault";
import { body, fail } from "../shared";

export const dynamic = "force-dynamic";

/** Change the password of the diary and its backups. Needs a session (see middleware). */
export async function POST(req: Request) {
  const b = await body(req);
  try {
    return NextResponse.json({ ok: true, ...changePassword(String(b.current ?? ""), String(b.next ?? "")) });
  } catch (e) {
    return fail(e);
  }
}
