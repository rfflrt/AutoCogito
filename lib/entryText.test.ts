import { describe, expect, it } from "vitest";
import { entryTitle, joinHeading, splitHeading } from "./entryText";

describe("entry titles", () => {
  it("uses a # heading as the title and the rest as the body", () => {
    expect(entryTitle("# The walk home\n\nLong walk with @maya.")).toEqual({ title: "The walk home", rest: "Long walk with @maya." });
  });

  it("falls back to the first sentence with tokens made readable", () => {
    const t = entryTitle("Coffee with @Ana-Lu at !Cafe-Luso #work. Then home.\n\nmood:8");
    expect(t.title).toBe("Coffee with Ana Lu at Cafe Luso work");
    expect(t.rest.startsWith("Then home.")).toBe(true);
  });

  it("does not treat a #tag at the start as a heading", () => {
    expect(entryTitle("#work was long today.").title).toBe("work was long today");
  });

  it("drops data-only lines from the fallback title", () => {
    expect(entryTitle("mood:8 sleep:7 [x]read").title).toBe("Untitled record");
  });
});

describe("editor heading helpers", () => {
  it("round-trips a title and body", () => {
    const body = joinHeading("Busy day", "Fixed a bug #work");
    expect(body).toBe("# Busy day\n\nFixed a bug #work");
    expect(splitHeading(body)).toEqual({ title: "Busy day", rest: "Fixed a bug #work" });
  });

  it("leaves bodies without a heading alone", () => {
    expect(splitHeading("Just text")).toEqual({ title: "", rest: "Just text" });
    expect(joinHeading("   ", "Just text")).toBe("Just text");
  });
});
