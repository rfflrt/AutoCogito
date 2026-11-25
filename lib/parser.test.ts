import { describe, expect, it } from "vitest";
import { parse, segments, setHabit, setMetric, tokenize } from "./parser";

describe("parse", () => {
  it("extracts every token type", () => {
    const p = parse(
      "Had lunch with @Ana and @João-Silva at !Lisbon-Cafe. #work #Coffee\n" +
        "mood:8 energy:6 sleep:7.5h steps:9200 spent:12,50€ workout:run [x]meditate [ ]read",
    );
    expect(p.people).toEqual([
      { key: "ana", name: "Ana", seen: true },
      { key: "joão-silva", name: "João Silva", seen: true },
    ]);
    expect(p.places).toEqual([{ key: "lisbon-cafe", name: "Lisbon Cafe" }]);
    expect(p.tags).toEqual(["work", "coffee"]);
    expect(p.metrics).toEqual([
      { key: "mood", value: 8, text: null },
      { key: "energy", value: 6, text: null },
      { key: "sleep", value: 7.5, text: null },
      { key: "steps", value: 9200, text: null },
      { key: "spent", value: 12.5, text: null },
      { key: "workout", value: null, text: "run" },
    ]);
    expect(p.habits).toEqual([
      { key: "meditate", done: true },
      { key: "read", done: false },
    ]);
  });

  it("ignores emails, urls, times, exclamations and prose colons", () => {
    const p = parse("mail me at ana@example.com, see https://x.io at 10:30. Great! Note: nothing #");
    expect(p.people).toEqual([]);
    expect(p.places).toEqual([]);
    expect(p.tags).toEqual([]);
    expect(p.metrics).toEqual([]);
  });

  it("dedupes case-insensitively and strips trailing punctuation", () => {
    const p = parse("@Ana met @ana. Then @Ana- left, mood:3 mood:9.");
    expect(p.people).toEqual([{ key: "ana", name: "Ana", seen: true }]);
    expect(p.metrics).toEqual([{ key: "mood", value: 9, text: null }]);
  });

  it("tells people you saw (@) from people you only mentioned (~)", () => {
    const p = parse("Lunch with @Ana. She said ~Pedro-Costa is moving.\n\nLater ~ana called.");
    expect(p.people).toEqual([
      { key: "ana", name: "Ana", seen: true },
      { key: "pedro-costa", name: "Pedro Costa", seen: false },
    ]);
    expect(p.mentions.filter((m) => m.kind === "person")).toEqual([
      { kind: "person", key: "ana", para: 0, seen: true },
      { kind: "person", key: "pedro-costa", para: 0, seen: false },
      { kind: "person", key: "ana", para: 1, seen: false },
    ]);
  });

  it("leaves approximate numbers like ~30 alone", () => {
    expect(parse("ran ~30 min, ~5km, a~b").people).toEqual([]);
  });

  it("does not treat mood:8abc as a metric", () => {
    expect(parse("mood:8abc").metrics).toEqual([]);
  });
});

describe("segments", () => {
  it("round-trips the original text", () => {
    const body = "Hi @Ana at !Home #x mood:5 [x]run end";
    expect(segments(body).map((s) => s.text).join("")).toBe(body);
    expect(segments(body).filter((s) => s.token).length).toBe(5);
  });
});

describe("setMetric / setHabit", () => {
  it("replaces an existing metric", () => {
    expect(setMetric("text mood:3 ok", "mood", 7)).toBe("text mood:7 ok");
  });
  it("appends to a trailing data line", () => {
    expect(setMetric("Dear diary\n\nmood:3", "energy", 5)).toBe("Dear diary\n\nmood:3 energy:5");
  });
  it("starts a new data line after prose", () => {
    expect(setMetric("Dear diary", "mood", 5)).toBe("Dear diary\n\nmood:5");
  });
  it("removes a metric", () => {
    expect(setMetric("a mood:3 energy:2", "mood", null)).toBe("a energy:2");
  });
  it("toggles habits", () => {
    const b = setHabit("x", "read", true);
    expect(b).toBe("x\n\n[x]read");
    expect(setHabit(b, "read", false)).toBe("x\n\n[ ]read");
    expect(tokenize(setHabit(b, "read", null)).length).toBe(0);
  });
});

describe("paragraphs", () => {
  it("numbers paragraphs separated by blank lines", () => {
    const body = "Morning with @Ana at !Cafe.\nStill morning #coffee\n\n  \nEvening at !Gym alone.\n\nmood:7";
    const m = parse(body).mentions;
    expect(m).toEqual([
      { kind: "person", key: "ana", para: 0, seen: true },
      { kind: "place", key: "cafe", para: 0, seen: true },
      { kind: "tag", key: "coffee", para: 0, seen: true },
      { kind: "place", key: "gym", para: 1, seen: true },
    ]);
    expect(tokenize(body).find((t) => t.type === "metric")?.para).toBe(2);
  });

  it("keeps one mention per paragraph but repeats across paragraphs", () => {
    const m = parse("@Ana and @ana\n\n@Ana again").mentions;
    expect(m).toEqual([
      { kind: "person", key: "ana", para: 0, seen: true },
      { kind: "person", key: "ana", para: 1, seen: true },
    ]);
  });
});
