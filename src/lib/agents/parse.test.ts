import { describe, expect, it } from "vitest";
import { MAX_PLAN_QUERIES, parseCritique, parsePlan } from "./parse";

describe("parsePlan", () => {
  it("accepts fenced JSON arrays and trims queries", () => {
    expect(parsePlan('```json\n["  first query ", "second"]\n```')).toEqual(["first query", "second"]);
  });

  it("caps query count and drops non-strings", () => {
    const raw = JSON.stringify([...Array(12)].map((_, i) => `q${i}`).concat([42, null, ""]));
    const queries = parsePlan(raw);
    expect(queries.length).toBe(MAX_PLAN_QUERIES);
    expect(queries[0]).toBe("q0");
  });

  it("rejects malformed or empty plans", () => {
    expect(() => parsePlan("not json")).toThrow();
    expect(() => parsePlan('{"a":1}')).toThrow();
    expect(() => parsePlan("[null, 1]")).toThrow();
  });
});

describe("parseCritique", () => {
  it("clamps scores and bounds feedback", () => {
    const result = parseCritique('{"score": 14, "feedback": "ok"}');
    expect(result.score).toBe(10);
    expect(parseCritique('{"score": -3, "feedback": "bad"}').score).toBe(1);
    expect(parseCritique(`{"score": 8, "feedback": "${"x".repeat(2000)}"}`).feedback.length).toBe(1000);
  });

  it("rejects non-numeric scores", () => {
    expect(() => parseCritique('{"score": "9"}')).toThrow();
    expect(() => parseCritique("[]")).toThrow();
  });
});
