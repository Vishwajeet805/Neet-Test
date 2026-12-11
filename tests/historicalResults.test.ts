import { describe, expect, it } from "vitest";
import {
  createHistoricalResultTemplate,
  exportHistoricalResults,
  parseHistoricalResultsJson,
  type HistoricalResult,
} from "../src/features/omr/historicalResults";

describe("versioned historical result JSON", () => {
  it("accepts an eight-result template with 180 explicit unavailable question rows per result", () => {
    const results = Array.from({ length: 8 }, (_, index) => ({
      ...createHistoricalResultTemplate(`MS${index + 1}`),
      importedAt: Date.now(),
    }));
    const parsed = parseHistoricalResultsJson(JSON.stringify({
      schemaVersion: "1.0",
      exportedAt: new Date().toISOString(),
      results,
    }));
    expect(parsed.results).toHaveLength(8);
    expect(parsed.results[0].questions).toHaveLength(180);
    expect(parsed.results[0].questions[0].starred).toBeNull();
    expect(parsed.results[0].subjects.physics.accuracy).toBeNull();
  });

  it("rejects duplicate result IDs inside one import file", () => {
    const row = { ...createHistoricalResultTemplate("MS1"), importedAt: Date.now() };
    expect(() => parseHistoricalResultsJson(JSON.stringify({
      schemaVersion: "1.0", exportedAt: new Date().toISOString(), results: [row, row],
    }))).toThrow(/duplicate resultId/);
  });

  it("rejects an incomplete question array rather than fabricating question data", () => {
    const row = { ...createHistoricalResultTemplate("MS1"), importedAt: Date.now(), questions: [] };
    expect(() => parseHistoricalResultsJson(JSON.stringify({
      schemaVersion: "1.0", exportedAt: new Date().toISOString(), results: [row],
    }))).toThrow(/exactly 180/);
  });

  it("exports portable data without account identifiers or sync state", () => {
    const base = createHistoricalResultTemplate("MS1");
    const result = {
      ...base, userId: "student-uuid", importedAt: Date.now(), syncStatus: "synced",
    } as HistoricalResult;
    const exported = exportHistoricalResults([result]);
    expect(exported.results[0]).not.toHaveProperty("userId");
    expect(exported.results[0]).not.toHaveProperty("syncStatus");
    expect(exported.results[0].resultId).toBe(base.resultId);
  });
});
