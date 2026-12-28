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
    expect(d.pragma("user_version", { simple: true })).toBe(4);
    expect(repo.personDetail("ana")!.withPeople.map((p) => p.key)).toEqual(["rui"]);
  });
});

describe("seen vs mentioned", () => {
  it("counts ~Name as a link but not as time spent together", () => {
    repo.saveEntry({ date: "2026-02-10", body: "Dinner with @Zoe. We talked about ~Max a lot.\n\nmood:9" });
    repo.saveEntry({ date: "2026-02-15", body: "~Zoe texted. @Max came over.\n\nmood:3" });
    const zoe = repo.personDetail("zoe")!;
    expect([zoe.n, zoe.seen, zoe.last]).toEqual([2, 1, "2026-02-10"]);
    expect(zoe.mood.v).toBe(9); // only the day you were with her
    expect(zoe.withPeople.map((p) => p.key)).toEqual(["max"]); // co-mention still links them
    const { entries } = repo.listEntries({ person: "zoe" });
    expect(entries).toHaveLength(2);
    expect(entries.find((e) => e.date === "2026-02-15")!.people.find((p) => p.key === "zoe")!.seen).toBe(false);
  });

  it("marks graph links that only come from ~mentions", () => {
    repo.saveEntry({ date: "2026-02-12", body: "@Zoe and @Max at !Pier.\n\n@Zoe at !Lab, talking about ~Max." });
    const g = repo.graphData();
    const link = (s: string, t: string) => g.links.find((l) => (l.source === s && l.target === t) || (l.source === t && l.target === s));
    expect(link("person:max", "person:zoe")?.seen).toBe(true); // together at the pier once
    expect(link("person:zoe", "place:lab")?.seen).toBe(true);
    expect(link("person:max", "place:lab")?.seen).toBe(false); // Max was only talked about there
  });

  it("keeps the ~ when renaming", () => {
    const id = repo.saveEntry({ date: "2026-02-20", body: "Saw @Zed, heard about ~zed's sister." });
    repo.renameEntity("person", "zed", "Zedd");
    expect(repo.getEntry(id)!.body).toBe("Saw @Zedd, heard about ~Zedd's sister.");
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
    const Database = (await import("better-sqlite3-multiple-ciphers")).default;
    const snap = new Database(path.join(dir, "backups", pre[0].file), { readonly: true });
    expect((snap.prepare("SELECT count(*) n FROM entries").get() as { n: number }).n).toBe(before);
    snap.close();
  });
});

describe("rename and merge", () => {
  it("renames a person everywhere and keeps their notes", () => {
    const id = repo.saveEntry({ date: "2026-03-01", body: "Lunch with @Bob at !Diner. Later @bob again." });
    repo.updatePerson("bob", { notes: "Met at school" });
    const r = repo.renameEntity("person", "bob", "Robert");
    expect(r).toEqual({ key: "robert", merged: false, entries: 1 });
    expect(repo.getEntry(id)!.body).toBe("Lunch with @Robert at !Diner. Later @Robert again.");
    expect(repo.personDetail("bob")).toBeNull();
    const robert = repo.personDetail("robert")!;
    expect(robert.name).toBe("Robert");
    expect(robert.notes).toBe("Met at school");
  });

  it("merges into an existing person, combining entries and notes", () => {
    repo.saveEntry({ date: "2026-03-02", body: "Coffee with @Bobby." });
    repo.updatePerson("bobby", { notes: "Likes jazz" });
    const r = repo.renameEntity("person", "bobby", "Robert");
    expect(r.merged).toBe(true);
    const robert = repo.personDetail("robert")!;
    expect(robert.n).toBe(2);
    expect(robert.notes).toBe("Met at school\n\nLikes jazz");
    expect(repo.personDetail("bobby")).toBeNull();
  });

  it("keeps a pinned location when merging places", () => {
    repo.saveEntry({ date: "2026-03-03", body: "Dinner at !The-Diner." });
    repo.updatePlace("diner", { lat: 38.7, lng: -9.1 });
    repo.renameEntity("place", "diner", "The Diner");
    const p = repo.placeDetail("the-diner")!;
    expect(p.n).toBe(2);
    expect([p.lat, p.lng]).toEqual([38.7, -9.1]);
  });

  it("rejects names that cannot be a token", () => {
    expect(() => repo.renameEntity("person", "robert", "Rob!")).toThrow();
  });
});

describe("collections", () => {
  it("includes entries in its date range plus hand-picked ones", () => {
    const inside = repo.saveEntry({ date: "2026-04-05", body: "Temple day in !Kyoto." });
    const outside = repo.saveEntry({ date: "2026-05-20", body: "Developed the trip photos." });
    const key = repo.saveCollection({ name: "Kyoto trip", date_from: "2026-04-01", date_to: "2026-04-10" });
    expect(key).toBe("kyoto-trip");
    expect(repo.listEntries({ collection: key }).entries.map((e) => e.id)).toEqual([inside]);

    repo.setEntryCollection(outside, key, true);
    expect(repo.listEntries({ collection: key }).total).toBe(2);
    expect(repo.entryCollections(outside, "2026-05-20")).toEqual([{ key, name: "Kyoto trip", manual: true, byDate: false }]);
    expect(repo.entryCollections(inside, "2026-04-05")[0].byDate).toBe(true);

    const c = repo.collectionDetail(key)!;
    expect([c.n, c.days, c.manual]).toEqual([2, 2, 1]);
    expect(c.topPlaces.map((p) => p.key)).toEqual(["kyoto"]);

    // a second collection with the same name gets its own key
    expect(repo.saveCollection({ name: "Kyoto trip" })).toBe("kyoto-trip-2");

    // survives export → replace import
    const dump = repo.exportAll();
    repo.importAll(dump, "replace");
    expect(repo.listEntries({ collection: key }).total).toBe(2);

    repo.setEntryCollection(repo.listEntries({ q: "photos" }).entries[0].id, key, false);
    expect(repo.listEntries({ collection: key }).total).toBe(1);
    repo.deleteCollection(key);
    expect(repo.collectionDetail(key)).toBeNull();
  });
});

describe("metric targets", () => {
  it("stores a target and keeps it through updates", () => {
    repo.saveMetricDef({ key: "sleep", target: 7.5 });
    expect(repo.metricDefs().find((m) => m.key === "sleep")!.target).toBe(7.5);
    repo.saveMetricDef({ key: "sleep", label: "Sleep" });
    expect(repo.metricDefs().find((m) => m.key === "sleep")!.target).toBe(7.5);
  });
});
