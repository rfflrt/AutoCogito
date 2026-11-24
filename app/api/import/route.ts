import { NextResponse } from "next/server";
import { importAll, totals } from "@/lib/repo";

export async function POST(req: Request) {
  const mode = new URL(req.url).searchParams.get("mode") === "replace" ? "replace" : "merge";
  let data;
  try {
    data = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!data || !Array.isArray(data.entries)) {
    return NextResponse.json({ error: "Not an AutoCogito export (missing entries[])" }, { status: 400 });
  }
  importAll(data, mode);
  return NextResponse.json({ ok: true, totals: totals() });
}
