import { NextResponse } from "next/server";
import { entityDays, renameEntity } from "@/lib/repo";

/** People and places with the days (and entries) they appear on: cues for the terminal client. */
export async function GET() {
  return NextResponse.json(entityDays());
}

/** Rename a person or place, or merge it into an existing one. */
export async function POST(req: Request) {
  const { kind, key, name } = await req.json();
  if ((kind !== "person" && kind !== "place") || typeof key !== "string" || typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "kind (person|place), key and name required" }, { status: 400 });
  }
  try {
    return NextResponse.json(renameEntity(kind, key, name));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
