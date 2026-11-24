import { NextResponse } from "next/server";
import { suggestions } from "@/lib/repo";

export async function GET() {
  return NextResponse.json(suggestions());
}
