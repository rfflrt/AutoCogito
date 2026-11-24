import { notFound } from "next/navigation";
import { Editor } from "./Editor";
import { getEntry } from "@/lib/repo";
import { today } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function WritePage({ searchParams }: { searchParams: Promise<{ id?: string; date?: string }> }) {
  const { id, date } = await searchParams;
  const entry = id ? getEntry(Number(id)) : null;
  if (id && !entry) notFound();
  return (
    <Editor
      key={entry?.id ?? "new"}
      initial={entry ? { id: entry.id, date: entry.date, body: entry.body } : { date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today(), body: "" }}
    />
  );
}
