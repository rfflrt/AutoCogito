"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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
    <div>
      <textarea
        value={notes}
        onChange={(e) => { setNotes(e.target.value); setState("idle"); }}
        onBlur={() => notes !== initial && save()}
        rows={4}
        placeholder={placeholder ?? "Notes: birthday, how you met, things to remember…"}
        className="hud-input resize-y !text-[13px]"
      />
      <div className="mt-1 h-4 font-mono text-[10px] text-ink-3">{state === "saving" ? "saving…" : state === "saved" ? "saved" : "saves when you click away"}</div>
    </div>
  );
}
