import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";

/**
 * Consistent snapshot of the diary. VACUUM INTO keeps the encryption, so the download opens
 * with the same password (in AutoCogito, or any SQLCipher 4 tool).
 */
export async function GET() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "autocogito-backup-"));
  const tmp = path.join(dir, "copy.db");
  try {
    db().prepare("VACUUM INTO ?").run(tmp);
    const buf = fs.readFileSync(tmp);
    return new Response(buf, {
      headers: { "content-type": "application/vnd.sqlite3", "content-disposition": `attachment; filename="autocogito-${today()}.db"` },
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
