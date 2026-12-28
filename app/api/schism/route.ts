import { NextResponse } from "next/server";
import { lastSchism, saveSchism } from "@/lib/schism";
import { vaultState } from "@/lib/vault";

export const dynamic = "force-dynamic";

/**
 * SCHISM verdicts for the desktop widget. Answers without a password, so it carries the three
 * verdicts and the tally only. While the diary is locked it serves the last verdicts it saw.
 */
export async function GET() {
  if (vaultState() !== "open") return NextResponse.json(lastSchism());
  try {
    return NextResponse.json(saveSchism());
  } catch {
    return NextResponse.json(lastSchism());
  }
}
