import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { formatTime } from "../../lib/format";

type SelectedItem = { type: "service"; id: string } | { type: "event"; id: string };

export function DashboardPage() {
  return <DashboardPageReal />;
}

const MOCK_SERVICES = [
  { _id: "svc1", name: "minicrm-backend", health: "error", monitoringState: "error · 3 events", lastSeenAt: Date.now() - 120000 },
  { _id: "svc2", name: "dokploy-traefik", health: "error", monitoringState: "error · 1 event", lastSeenAt: Date.now() - 300000 },
  { _id: "svc3", name: "zeroops-collector", health: "warning", monitoringState: "warning", lastSeenAt: Date.now() - 900000 },
  { _id: "svc4", name: "postgres-main", health: "healthy", monitoringState: "healthy · monitored", lastSeenAt: Date.now() - 60000 },
  { _id: "svc5", name: "redis-cache", health: "healthy", monitoringState: "healthy · monitored", lastSeenAt: Date.now() - 60000 },
  { _id: "svc6", name: "minio-storage", health: "discovered", monitoringState: "discovered", lastSeenAt: Date.now() - 14400000 },
] as Array<Doc<"services">>;

const MOCK_EVENTS = [
  { _id: "evt1", service: "minicrm-backend", level: "error", message: "Timeout connecting to database after 30s", createdAt: Date.now() - 120000 },
  { _id: "evt2", service: "dokploy-traefik", level: "error", message: "Backend connection refused on port 3000", createdAt: Date.now() - 180000 },
  { _id: "evt3", service: "zeroops-collector", level: "warning", message: "Docker socket latency exceeds threshold (120ms)", createdAt: Date.now() - 600000 },
  { _id: "evt4", service: "postgres-main", level: "info", message: "Health check passed — response time 4ms", createdAt: Date.now() - 900000 },
  { _id: "evt5", service: "redis-cache", level: "info", message: "Cache hit ratio 94% — operating normally", createdAt: Date.now() - 1200000 },
] as Array<Doc<"events">>;

const MOCK_INCIDENTS = [
  { _id: "inc1", title: "Timeout minicrm-backend", status: "open", needsReview: true, createdAt: Date.now() - 300000 },
  { _id: "inc2", title: "Traefik connection refused", status: "investigating", needsReview: true, createdAt: Date.now() - 600000 },
] as Array<Doc<"incidents">>;

function DashboardPageMock() {
  const [selectedItem, setSelectedItem] = useState<SelectedItem | null>(null);
  const serviceList = MOCK_SERVICES;
  const eventList = MOCK_EVENTS;
  const incidentList = MOCK_INCIDENTS;

  const sortedEvents = [...eventList].sort((a, b) => b.createdAt - a.createdAt);
  const displayedEvents = sortedEvents.slice(0, 20);

  const selectedService = selectedItem?.type === "service"
    ? serviceList.find((s) => s._id === selectedItem.id) ?? null
    : null;
  const selectedEvent = selectedItem?.type === "event"
    ? eventList.find((e) => e._id === selectedItem.id) ?? null
    : null;

  const problemServices = serviceList.filter(
    (s) => s.health === "error" || s.health === "critical",
  ).length;
  const needsReviewCount = incidentList.filter((i) => i.needsReview).length;

  const kpis = [
    { title: "Сервисов", value: serviceList.length },
    { title: "Проблемных", value: problemServices },
    { title: "Инцидентов", value: incidentList.length },
    { title: "Требуют проверки", value: needsReviewCount },
  ];

  return renderDashboard({ kpis, serviceList, displayedEvents, selectedItem, setSelectedItem, selectedService, selectedEvent, eventList, lastCollectorStatus: undefined });
}

function DashboardPageReal() {
  const services = useQuery(api.services.list, { limit: 200 });
  const events = useQuery(api.events.list, { limit: 40 });
  const incidents = useQuery(api.incidents.list, { limit: 16 });
  const audit = useQuery(api.audit.list, { limit: 8 });
  const [selectedItem, setSelectedItem] = useState<SelectedItem | null>(null);

  const serviceList = (services ?? []) as Array<Doc<"services">>;
  const eventList = (events ?? []) as Array<Doc<"events">>;
  const incidentList = (incidents ?? []) as Array<Doc<"incidents">>;
  const auditList = (audit ?? []) as Array<Doc<"auditRuns">>;

  const sortedEvents = [...eventList].sort((a, b) => b.createdAt - a.createdAt);
  const displayedEvents = sortedEvents.slice(0, 20);

  const selectedService = selectedItem?.type === "service"
    ? serviceList.find((s) => s._id === selectedItem.id) ?? null
    : null;
  const selectedEvent = selectedItem?.type === "event"
    ? eventList.find((e) => e._id === selectedItem.id) ?? null
    : null;

  const problemServices = serviceList.filter(
    (s) => s.health === "error" || s.health === "critical",
  ).length;
  const needsReviewCount = incidentList.filter((i) => i.needsReview).length;

  const lastCollector = auditList.find((entry) => entry.action?.includes("collector"));

  const kpis = [
    { title: "Сервисов", value: serviceList.length },
    { title: "Проблемных", value: problemServices },
    { title: "Инцидентов", value: incidentList.length },
    { title: "Требуют проверки", value: needsReviewCount },
  ];

  return renderDashboard({ kpis, serviceList, displayedEvents, selectedItem, setSelectedItem, selectedService, selectedEvent, eventList, lastCollectorStatus: lastCollector?.status });
}

type RenderInput = {
  kpis: Array<{ title: string; value: number }>;
  serviceList: Array<Doc<"services">>;
  displayedEvents: Array<Doc<"events">>;
  selectedItem: SelectedItem | null;
  setSelectedItem: (item: SelectedItem | null) => void;
  selectedService: Doc<"services"> | null;
  selectedEvent: Doc<"events"> | null;
  eventList: Array<Doc<"events">>;
  lastCollectorStatus: string | null | undefined;
};

function renderDashboard(input: RenderInput) {
  const { kpis, serviceList, displayedEvents, selectedItem, setSelectedItem, selectedService, selectedEvent, eventList, lastCollectorStatus } = input;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Операционная сводка</p>
          <h1>Панель мониторинга</h1>
          <p className="muted">Состояние сервисов, последние события и контекст.</p>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Ключевые показатели">
        {kpis.map((metric) => (
          <Metric key={metric.title} title={metric.title} value={metric.value} />
        ))}
      </section>

      <section className="dash-triple ops-workbench">
        <Card className="services-card">
          <CardHeader>
            <CardTitle>
              Сервисы
              <span className="card-count">{serviceList.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {serviceList.length === 0 ? (
              <p className="empty-state">Сервисов пока нет.</p>
            ) : (
              serviceList.map((service) => {
                const isSelected = selectedItem?.type === "service" && selectedItem.id === service._id;
                const dotClass = statusDotClass(service.health);

                return (
                  <button
                    key={service._id}
                    type="button"
                    className={`svc-item${isSelected ? " selected" : ""}`}
                    onClick={() => setSelectedItem({ type: "service", id: service._id })}
                  >
                    <span className={`svc-dot ${dotClass}`} />
                    <span className="svc-info">
                      <span className="svc-name">{service.name}</span>
                      <span className={`svc-meta ${dotClass}`}>
                        {service.health ?? "unknown"}
                        {service.monitoringState ? ` · ${service.monitoringState}` : ""}
                        {service.lastSeenAt != null ? ` · ${formatTime(service.lastSeenAt)}` : ""}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card className="timeline-card">
          <CardHeader>
            <CardTitle>Таймлайн</CardTitle>
          </CardHeader>
          <CardContent>
            {displayedEvents.length === 0 ? (
              <p className="empty-state">Событий пока нет.</p>
            ) : (
              <>
                <div className="tl-table">
                  <span className="tl-hdr">Время</span>
                  <span className="tl-hdr">Сервис</span>
                  <span className="tl-hdr">Уровень</span>
                  <span className="tl-hdr">Сообщение</span>
                </div>
                {displayedEvents.map((event) => {
                  const isSelected = selectedItem?.type === "event" && selectedItem.id === event._id;
                  const levelClass = event.level === "error" ? "error" : event.level === "warning" ? "warning" : "info";

                  return (
                    <div
                      key={event._id}
                      className={`tl-table tl-row${isSelected ? " selected" : ""}`}
                      onClick={() => setSelectedItem({ type: "event", id: event._id })}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          setSelectedItem({ type: "event", id: event._id });
                        }
                      }}
                    >
                      <span className="tl-cell-time">{event.createdAt != null ? formatTime(event.createdAt) : "-"}</span>
                      <span className="tl-cell-service">{event.service ?? "unknown"}</span>
                      <span className={`tl-cell-level ${levelClass}`}>{event.level ?? "info"}</span>
                      <span className="tl-cell-msg">{event.message}</span>
                    </div>
                  );
                })}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="context-card">
          <CardHeader>
            <CardTitle>Контекст</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="ctx-block">
              <h3 className="context-card-title">Системная сводка</h3>
              <div className="ctx-status">
                <span className="ctx-dot ok" />
                <span className="ctx-text">Convex: connected</span>
              </div>
              <div className="ctx-status">
                <span className={`ctx-dot ${sysDotClass(lastCollectorStatus)}`} />
                <span className="ctx-text">
                  Collector: {lastCollectorStatus ?? "no data"}
                </span>
              </div>
              <div className="ctx-status">
                <span className="ctx-dot ok" />
                <span className="ctx-text">LLM: configured</span>
              </div>

              <hr className="ctx-divider" />

              {selectedService ? (
                <ServiceDetail service={selectedService} events={eventList.filter((e) => e.service === selectedService.name)} />
              ) : selectedEvent ? (
                <EventDetail event={selectedEvent} />
              ) : (
                <div className="ctx-hint">
                  <h4>Нет выбранного элемента</h4>
                  <p>Выберите сервис из списка слева или событие на таймлайне, чтобы увидеть подробности.</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  const isProblem = title === "Проблемных" && Number(value) > 0;
  const isIncidents = title === "Инцидентов" && Number(value) > 0;
  const isReview = title === "Требуют проверки" && Number(value) > 0;
  const valueColor = isProblem ? "#EF4444" : isIncidents ? "#F59E0B" : isReview ? "#7C3AED" : undefined;

  return (
    <article className="card metric">
      <p className="eyebrow">{title}</p>
      <div className="metric-value" style={valueColor ? { color: valueColor } : undefined}>{value}</div>
    </article>
  );
}

function ServiceDetail({ service, events }: { service: Doc<"services">; events: Array<Doc<"events">> }) {
  return (
    <div className="detail-stack">
      <section>
        <h3>{service.name}</h3>
        <dl className="detail-grid">
          <dt>ID</dt>
          <dd>{service._id}</dd>
          <dt>Health</dt>
          <dd>{service.health ?? "unknown"}</dd>
          <dt>Status</dt>
          <dd>{service.monitoringState ?? "unknown"}</dd>
          <dt>Last seen</dt>
          <dd>{service.lastSeenAt != null ? formatTime(service.lastSeenAt) : "-"}</dd>
        </dl>
      </section>
      {events.length > 0 ? (
        <section>
          <h3>Связанные события ({events.length})</h3>
          <ul className="evidence-list">
            {events.slice(0, 8).map((event) => (
              <li key={event._id}>
                {formatTime(event.createdAt)} · <strong>{event.level}</strong> · {event.message}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h3>Сырые данные</h3>
        <pre className="pre-box">{JSON.stringify(service, null, 2)}</pre>
      </section>
    </div>
  );
}

function EventDetail({ event }: { event: Doc<"events"> }) {
  return (
    <div className="detail-stack">
      <section>
        <h3>Событие</h3>
        <dl className="detail-grid">
          <dt>Время</dt>
          <dd>{event.createdAt != null ? formatTime(event.createdAt) : "-"}</dd>
          <dt>Сервис</dt>
          <dd>{event.service ?? "unknown"}</dd>
          <dt>Уровень</dt>
          <dd>{event.level ?? "info"}</dd>
          <dt>Сообщение</dt>
          <dd>{event.message}</dd>
        </dl>
      </section>
      <section>
        <h3>Сырые данные</h3>
        <pre className="pre-box">{JSON.stringify(event, null, 2)}</pre>
      </section>
    </div>
  );
}

function statusDotClass(health: string | null | undefined): string {
  if (health === "error" || health === "critical") return "status-error";
  if (health === "warning") return "status-warning";
  if (health === "healthy" || health === "ok" || health === "running") return "status-healthy";
  if (health === "discovered") return "status-discovered";
  return "status-unknown";
}

function sysDotClass(status: string | null | undefined): string {
  const s = (status ?? "").toLowerCase();
  if (s === "error" || s === "critical") return "error";
  if (s === "warning" || s === "needs_review") return "warning";
  return "ok";
}
