"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Borderless notes field that saves on blur. */
export function NotesEditor({ endpoint, initial, placeholder }: { endpoint: string; initial: string; placeholder?: string }) {
  const [notes, setNotes] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const router = useRouter();
  const save = async () => {
    setState("saving");
    await fetch(endpoint, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ notes }) });
    setState("saved");
    router.refresh();
  };
  return (
    <div className="flex h-full flex-col">
      <textarea
        value={notes}
        onChange={(e) => { setNotes(e.target.value); setState("idle"); }}
        onBlur={() => notes !== initial && save()}
        rows={9}
        placeholder={placeholder ?? "Birthday, how you met, things to remember…"}
        className="min-h-[200px] w-full flex-1 resize-y bg-transparent text-[14px] leading-relaxed text-ink outline-none placeholder:text-ink-3"
      />
      <div className="sys mt-3 text-[10px] text-sig">
        {state === "saving" ? "Saving…" : state === "saved" ? "Note saved" : "Edit note → saves when you click away"}
      </div>
    </div>
  );
}
