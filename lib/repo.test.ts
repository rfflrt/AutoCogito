import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// isolated throwaway database for this test file
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "autocogito-test-"));
process.env.DIARY_DB = path.join(dir, "test.db");

type Repo = typeof import("./repo");
let repo: Repo;

beforeAll(async () => {
  repo = await import("./repo");
  repo.saveEntry({
    date: "2026-01-10",
    body: "Coffee with @Ana and @Rui at !Cafe #coffee.\n\nLater, !Gym alone #fitness.\n\nmood:8",
  });
  repo.saveEntry({ date: "2026-01-11", body: "Walk with @Ana at !Park. Then !Cafe with @Ana." });
});

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("paragraph-based links", () => {
  it("links people and places only within the same paragraph", () => {
    const ana = repo.personDetail("ana")!;
    expect(ana.withPeople.map((p) => p.key)).toEqual(["rui"]);
    // Cafe in 2 entries, Park in 1, Gym never (different paragraph)
    expect(ana.atPlaces).toEqual([
      { key: "cafe", name: "Cafe", n: 2 },
      { key: "park", name: "Park", n: 1 },
    ]);
    expect(ana.tags.map((t) => t.name)).toEqual(["coffee"]);
  });

  it("place pages use the same rule", () => {
    const gym = repo.placeDetail("gym")!;
    expect(gym.people).toEqual([]);
    expect(gym.tags.map((t) => t.name)).toEqual(["fitness"]);
  });

  it("graph has no Ana–Gym edge but keeps Ana–Cafe with count 2", () => {
    const g = repo.graphData();
    const edge = (s: string, t: string) => g.links.find((l) => l.source === s && l.target === t);
    expect(edge("person:ana", "place:gym")).toBeUndefined();
    expect(edge("person:ana", "place:cafe")?.n).toBe(2);
  });

  it("re-indexes mentions when an entry is edited", () => {
    const { entries } = repo.listEntries({ from: "2026-01-10", to: "2026-01-10" });
    repo.saveEntry({ id: entries[0].id, date: "2026-01-10", body: "@Ana and @Rui at !Cafe, then !Gym #coffee" });
    expect(repo.personDetail("ana")!.atPlaces.map((p) => p.key)).toContain("gym");
  });
});

describe("migration", () => {
  it("backfills mentions for databases created before paragraph links", async () => {
    const { db, migrate } = await import("./db");
    const d = db();
    const before = (d.prepare("SELECT count(*) n FROM entry_mentions").get() as { n: number }).n;
    // simulate a v0 diary: no paragraph mentions recorded
    d.exec("DELETE FROM entry_mentions");
    d.pragma("user_version = 0");
    migrate(d);
    const after = (d.prepare("SELECT count(*) n FROM entry_mentions").get() as { n: number }).n;
    expect(after).toBe(before);
    expect(d.pragma("user_version", { simple: true })).toBe(1);
    expect(repo.personDetail("ana")!.withPeople.map((p) => p.key)).toEqual(["rui"]);
  });
});

describe("backups", () => {
  it("takes one daily snapshot and a snapshot before replace-all imports", async () => {
    const { listBackups } = await import("./db");
    // saveEntry in beforeAll already triggered today's snapshot
    const daily = listBackups().filter((b) => b.kind === "daily");
    expect(daily).toHaveLength(1);
    repo.saveEntry({ date: "2026-01-12", body: "Another day." });
    expect(listBackups().filter((b) => b.kind === "daily")).toHaveLength(1);

    const before = repo.totals().entries;
    repo.importAll({ ...repo.exportAll(), entries: [{ date: "2026-02-01", body: "Only this." }] } as ReturnType<typeof repo.exportAll>, "replace");
    expect(repo.totals().entries).toBe(1);
    const pre = listBackups().filter((b) => b.kind === "pre-import");
    expect(pre).toHaveLength(1);
    // the snapshot holds the diary as it was before the import
    const Database = (await import("better-sqlite3")).default;
    const snap = new Database(path.join(dir, "backups", pre[0].file), { readonly: true });
    expect((snap.prepare("SELECT count(*) n FROM entries").get() as { n: number }).n).toBe(before);
    snap.close();
  });
});
