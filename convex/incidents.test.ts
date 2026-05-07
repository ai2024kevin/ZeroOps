import { describe, expect, it } from "vitest";
import { normalizeIncidentSummary } from "./incidents";

describe("normalizeIncidentSummary", () => {
  it("сохраняет необязательное summary только после trim", () => {
    expect(normalizeIncidentSummary("  Проверка выбранных событий  ")).toBe("Проверка выбранных событий");
    expect(normalizeIncidentSummary("   ")).toBeUndefined();
    expect(normalizeIncidentSummary(undefined)).toBeUndefined();
  });
});
