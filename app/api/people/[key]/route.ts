import { NextResponse } from "next/server";
import { updatePerson } from "@/lib/repo";

export async function PATCH(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const { notes, name } = await req.json();
  updatePerson(key, { notes: typeof notes === "string" ? notes : undefined, name: typeof name === "string" && name.trim() ? name.trim() : undefined });
  return NextResponse.json({ ok: true });
}
