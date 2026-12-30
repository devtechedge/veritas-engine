export const MAX_PLAN_QUERIES = 5;
export const MAX_QUERY_LEN = 200;
export const MAX_FEEDBACK_LEN = 1000;

function stripFences(raw: string): string {
  return raw.replace(/```(?:json)?/gi, "").trim();
}

/** Validate an LLM plan response into a small list of bounded search queries. */
export function parsePlan(raw: string): string[] {
  const parsed: unknown = JSON.parse(stripFences(raw));
  if (!Array.isArray(parsed)) throw new Error("plan must be an array");
  const queries = parsed
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().replace(/\s+/g, " "))
    .filter((item) => item.length > 0 && item.length <= MAX_QUERY_LEN)
    .slice(0, MAX_PLAN_QUERIES);
  if (!queries.length) throw new Error("plan is empty");
  return queries;
}

/** Validate and clamp a critic score in 1..10, with bounded feedback text. */
export function parseCritique(raw: string): { score: number; feedback: string } {
  const parsed: unknown = JSON.parse(stripFences(raw));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("critique must be an object");
  }
  const rec = parsed as { score?: unknown; feedback?: unknown };
  if (typeof rec.score !== "number" || !Number.isFinite(rec.score)) {
    throw new Error("critique score must be a number");
  }
  const score = Math.min(10, Math.max(1, Math.round(rec.score)));
  const feedback = typeof rec.feedback === "string" ? rec.feedback.trim().slice(0, MAX_FEEDBACK_LEN) : "";
  return { score, feedback };
}
