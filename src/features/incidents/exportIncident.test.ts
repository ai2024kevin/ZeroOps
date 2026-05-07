import { describe, expect, it } from "vitest";
import { buildIncidentCsv, buildIncidentExport, buildIncidentExportFileName } from "./exportIncident";

const detail = {
  incident: {
    _id: "inc_1234567890",
    _creationTime: 1,
    createdAt: Date.parse("2026-05-07T09:10:00.000Z"),
    title: "Payment degradation",
    status: "open",
    needsReview: true,
    summary: "Платежи деградируют",
  },
  events: [
    {
      _id: "evt_1",
      _creationTime: 1,
      createdAt: Date.parse("2026-05-07T09:06:00.000Z"),
      service: "payment-api",
      level: "error",
      message: "DB locked, retry 3",
      source: "manual",
      metadata: {},
    },
    {
      _id: "evt_2",
      _creationTime: 2,
      createdAt: Date.parse("2026-05-07T09:07:00.000Z"),
      service: "gateway",
      level: "warning",
      message: "Gateway saw slow payment responses",
      source: "manual",
      metadata: {},
    },
  ],
  diagnoses: [
    {
      _id: "diag_1",
      _creationTime: 3,
      createdAt: Date.parse("2026-05-07T09:11:00.000Z"),
      incidentId: "inc_1234567890",
      needsReview: true,
      durationMs: 840,
      diagnosis: {
        root_cause_hypothesis: "Вероятна блокировка записи в БД платежей",
        confidence: "low",
        affected_services: ["payment-api", "gateway"],
        evidence: ["DB locked", "gateway slowdown"],
        next_steps: ["Собрать lock metrics"],
        missing_data: ["DB wait graph"],
        needs_review: true,
        review_reason: "Недостаточно метрик БД",
      },
    },
  ],
} as any;

describe("incident export", () => {
  it("строит JSON пакет выбранного инцидента", () => {
    const exported = buildIncidentExport(detail, "2026-05-07T09:12:00.000Z");

    expect(exported.exportedAt).toBe("2026-05-07T09:12:00.000Z");
    expect(exported.incident.title).toBe("Payment degradation");
    expect(exported.incident.needsReview).toBe(true);
    expect(exported.events).toHaveLength(2);
    expect(exported.diagnoses[0].diagnosis.root_cause_hypothesis).toContain("блокировка");
  });

  it("строит CSV с одной строкой на событие и диагнозом инцидента", () => {
    const csv = buildIncidentCsv(detail);

    expect(csv.split("\n")).toHaveLength(3);
    expect(csv).toContain("incident_id,incident_title,incident_status");
    expect(csv).toContain('"Payment degradation"');
    expect(csv).toContain('"payment-api"');
    expect(csv).toContain('"low"');
    expect(csv).toContain('"Вероятна блокировка записи в БД платежей"');
  });

  it("создаёт безопасное имя файла", () => {
    expect(buildIncidentExportFileName(detail.incident, "json")).toBe("zeroops-incident-inc_12345678.json");
    expect(buildIncidentExportFileName(detail.incident, "csv")).toBe("zeroops-incident-inc_12345678.csv");
  });
});
