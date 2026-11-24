import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { db } from "@/lib/db";
import { today } from "@/lib/dates";

/** Consistent snapshot of the SQLite file. */
export async function GET() {
  const tmp = path.join(os.tmpdir(), `autocogito-backup-${Date.now()}.db`);
  await db().backup(tmp);
  const buf = fs.readFileSync(tmp);
  fs.rmSync(tmp, { force: true });
  return new Response(buf, {
    headers: { "content-type": "application/vnd.sqlite3", "content-disposition": `attachment; filename="autocogito-${today()}.db"` },
  });
}
