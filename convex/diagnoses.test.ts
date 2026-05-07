import { describe, expect, it } from "vitest";
import { fallbackDiagnosis, validateDiagnosis } from "./diagnoses";

describe("fallbackDiagnosis", () => {
  it("создаёт безопасный low-confidence диагноз с ручной проверкой", () => {
    expect(fallbackDiagnosis("LLM_UNCONFIGURED")).toMatchObject({
      confidence: "low",
      needs_review: true,
      review_reason: "LLM_UNCONFIGURED",
    });
  });
});

describe("validateDiagnosis", () => {
  it("отклоняет не-объект как невалидный JSON", () => {
    expect(validateDiagnosis(null)).toMatchObject({
      confidence: "low",
      needs_review: true,
      review_reason: "INVALID_JSON",
    });
  });

  it("помечает диагноз как needs_review при пустых доказательствах", () => {
    expect(validateDiagnosis({ root_cause_hypothesis: "Нет CPU", confidence: "high", evidence: [] })).toMatchObject({
      confidence: "high",
      needs_review: true,
      review_reason: "LOW_CONFIDENCE_OR_INSUFFICIENT_EVIDENCE",
    });
  });

  it("принимает валидный диагноз с доказательствами", () => {
    expect(
      validateDiagnosis({
        root_cause_hypothesis: "worker завис на таймаутах",
        confidence: "medium",
        affected_services: ["worker"],
        evidence: ["timeout в логах"],
        next_steps: ["проверить очередь"],
        missing_data: [],
        needs_review: false,
      }),
    ).toMatchObject({
      confidence: "medium",
      affected_services: ["worker"],
      needs_review: false,
      review_reason: null,
    });
  });

  it("понижает неизвестную confidence до low", () => {
    expect(validateDiagnosis({ confidence: "certain", evidence: ["лог"] })).toMatchObject({
      confidence: "low",
      needs_review: true,
      review_reason: "LOW_CONFIDENCE_OR_INSUFFICIENT_EVIDENCE",
    });
  });

  it("заменяет пустой review_reason при needs_review", () => {
    expect(validateDiagnosis({ confidence: "low", evidence: ["лог"], review_reason: "" })).toMatchObject({
      needs_review: true,
      review_reason: "LOW_CONFIDENCE_OR_INSUFFICIENT_EVIDENCE",
    });
  });
});
