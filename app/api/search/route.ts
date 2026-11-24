import { NextResponse } from "next/server";
import { listEntries, listPeople, listPlaces, listTags } from "@/lib/repo";

/** Quick search for the command palette. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (!q) return NextResponse.json({ entries: [], people: [], places: [], tags: [] });
  const lq = q.replace(/^[@!#]/, "").toLowerCase();
  const match = (s: string) => s.toLowerCase().includes(lq);
  return NextResponse.json({
    people: listPeople().filter((p) => match(p.name) || match(p.key)).slice(0, 5).map(({ key, name }) => ({ key, name })),
    places: listPlaces().filter((p) => match(p.name) || match(p.key)).slice(0, 5).map(({ key, name }) => ({ key, name })),
    tags: listTags().filter((t) => match(t.name)).slice(0, 5).map((t) => t.name),
    entries: listEntries({ q, limit: 6 }).entries.map((e) => ({ id: e.id, date: e.date, snippet: e.snippet ?? "" })),
  });
}
