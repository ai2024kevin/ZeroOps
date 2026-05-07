export type MockService = {
  id: string;
  name: string;
  monitoringState: "discovered" | "monitored" | "muted" | "ignored";
  status: string;
  image: string;
  ports: string[];
  lastSeenAt: number;
};

export type MockEvent = {
  id: string;
  createdAt: number;
  service: string;
  level: "info" | "warning" | "error";
  source: "manual" | "docker_snapshot" | "system";
  message: string;
};

export type MockIncident = {
  id: string;
  createdAt: number;
  title: string;
  status: "open" | "closed";
  needsReview: boolean;
  summary?: string;
};

export const mockServices: MockService[] = [
  { id: "svc-api", name: "zero:api", monitoringState: "monitored", status: "running", image: "zero-api:latest", ports: ["3000/tcp"], lastSeenAt: Date.now() - 60_000 },
  { id: "svc-worker", name: "zero:worker", monitoringState: "monitored", status: "restarting", image: "zero-worker:latest", ports: [], lastSeenAt: Date.now() - 90_000 },
  { id: "svc-registry", name: "registry", monitoringState: "discovered", status: "exited", image: "registry:2", ports: ["5000/tcp"], lastSeenAt: Date.now() - 180_000 },
  { id: "svc-convex", name: "convex", monitoringState: "monitored", status: "running", image: "convex-backend:latest", ports: ["3210/tcp", "3211/tcp"], lastSeenAt: Date.now() - 45_000 },
  { id: "svc-caddy", name: "host:caddy.service", monitoringState: "monitored", status: "running", image: "Caddy reverse proxy", ports: [], lastSeenAt: Date.now() - 30_000 },
  { id: "svc-postgres", name: "host:postgresql.service", monitoringState: "monitored", status: "running", image: "PostgreSQL database", ports: [], lastSeenAt: Date.now() - 30_000 },
];

export const mockEvents: MockEvent[] = [
  { id: "evt-1", createdAt: Date.now() - 120_000, service: "zero:api", level: "warning", source: "docker_snapshot", message: "Рост 5xx ответов до 12% за последние 10 минут" },
  { id: "evt-2", createdAt: Date.now() - 100_000, service: "zero:worker", level: "error", source: "docker_snapshot", message: "Очередь задач растёт, обработчик возвращает timeout" },
  { id: "evt-3", createdAt: Date.now() - 80_000, service: "registry", level: "error", source: "manual", message: "Push образа завершился ошибкой storage backend" },
  { id: "evt-4", createdAt: Date.now() - 60_000, service: "convex", level: "info", source: "system", message: "Плановая проверка здоровья завершилась успешно" },
];

export const mockIncidents: MockIncident[] = [
  { id: "inc-1", createdAt: Date.now() - 240_000, title: "Падение worker и рост 5xx", status: "open", needsReview: true, summary: "Вероятная деградация очереди задач; нужны логи worker и история деплоя." },
];

export const mockAudit = [
  { id: "audit-1", createdAt: Date.now() - 180_000, action: "collector.ingestSnapshot", status: "ok", actorType: "collector", durationMs: 42, requestId: "collector_mock_1" },
  { id: "audit-2", createdAt: Date.now() - 70_000, action: "diagnoses.runForIncident", status: "needs_review", actorType: "system", durationMs: 380, requestId: "diagnosis_mock_1" },
  { id: "audit-3", createdAt: Date.now() - 25_000, action: "diagnoses.persistAuditRecord", status: "error", actorType: "system", durationMs: 145, requestId: "audit_error_mock_1" },
];
