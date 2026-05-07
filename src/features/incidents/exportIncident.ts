import type { Doc } from "../../../convex/_generated/dataModel";

type IncidentDetail = {
  incident: Doc<"incidents">;
  events: Array<Doc<"events">>;
  diagnoses: Array<Doc<"diagnoses">>;
};

type ExportFormat = "json" | "csv";

function iso(value?: number) {
  return value ? new Date(value).toISOString() : "";
}

function csvCell(value: unknown) {
  const text = value == null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function latestDiagnosis(detail: IncidentDetail) {
  return detail.diagnoses[0];
}

export function buildIncidentExport(detail: IncidentDetail, exportedAt = new Date().toISOString()) {
  return {
    exportedAt,
    incident: {
      id: detail.incident._id,
      title: detail.incident.title,
      status: detail.incident.status,
      needsReview: detail.incident.needsReview,
      summary: detail.incident.summary ?? null,
      createdAt: iso(detail.incident.createdAt),
    },
    events: detail.events.map((event) => ({
      id: event._id,
      service: event.service,
      level: event.level,
      message: event.message,
      source: event.source,
      createdAt: iso(event.createdAt),
      ts: event.ts ?? null,
    })),
    diagnoses: detail.diagnoses.map((diagnosis) => ({
      id: diagnosis._id,
      createdAt: iso(diagnosis.createdAt),
      needsReview: diagnosis.needsReview,
      durationMs: diagnosis.durationMs,
      error: diagnosis.error ?? null,
      diagnosis: diagnosis.diagnosis,
    })),
  };
}

export function buildIncidentCsv(detail: IncidentDetail) {
  const diagnosis = latestDiagnosis(detail);
  const diagnosisBody = diagnosis?.diagnosis as Record<string, unknown> | undefined;
  const header = [
    "incident_id",
    "incident_title",
    "incident_status",
    "incident_needs_review",
    "event_id",
    "event_created_at",
    "service",
    "level",
    "message",
    "diagnosis_confidence",
    "diagnosis_needs_review",
    "root_cause_hypothesis",
  ];
  const rows = detail.events.map((event) => [
    detail.incident._id,
    detail.incident.title,
    detail.incident.status,
    detail.incident.needsReview,
    event._id,
    iso(event.createdAt),
    event.service,
    event.level,
    event.message,
    diagnosisBody?.confidence ?? "",
    diagnosis?.needsReview ?? diagnosisBody?.needs_review ?? "",
    diagnosisBody?.root_cause_hypothesis ?? "",
  ]);

  return [header.join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\n");
}

export function buildIncidentExportFileName(incident: Doc<"incidents">, format: ExportFormat) {
  return `zeroops-incident-${incident._id.slice(0, 12)}.${format}`;
}

export function downloadIncidentExport(detail: IncidentDetail, format: ExportFormat) {
  const content = format === "json"
    ? JSON.stringify(buildIncidentExport(detail), null, 2)
    : buildIncidentCsv(detail);
  const type = format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8";
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildIncidentExportFileName(detail.incident, format);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
