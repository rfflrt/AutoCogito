import { NextResponse } from "next/server";
import { updatePlace } from "@/lib/repo";

export async function PATCH(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const b = await req.json();
  const coord = (v: unknown) => (v === null ? null : typeof v === "number" && Number.isFinite(v) ? v : undefined);
  updatePlace(key, {
    notes: typeof b.notes === "string" ? b.notes : undefined,
    name: typeof b.name === "string" && b.name.trim() ? b.name.trim() : undefined,
    lat: coord(b.lat), lng: coord(b.lng),
  });
  return NextResponse.json({ ok: true });
}
