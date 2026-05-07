import { FormEvent, useMemo, useState } from "react";
import { Badge, type BadgeProps } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { ScrollArea } from "../components/ui/scroll-area";
import { chooseSelectedId } from "../features/shared/masterDetail";
import {
  buildSignals,
  buildTrustSignal,
  summarizeKpis,
  type OperatorSignal,
  type SignalEvent,
  type SignalIncident,
  type SignalService,
  type SignalSeverity,
} from "../features/signals/signalModel";
import { formatTime, shortText } from "../lib/format";
import { mockAudit, mockEvents, mockIncidents, mockServices, type MockEvent, type MockIncident, type MockService } from "./mockData";

type Tab = "dashboard" | "services" | "incidents" | "audit";
type ServiceFilter = "all" | "problem" | "monitored" | "discovered" | "critical";

const serviceFilters: Array<{ id: ServiceFilter; label: string }> = [
  { id: "all", label: "Все" },
  { id: "problem", label: "Проблемные" },
  { id: "monitored", label: "Monitored" },
  { id: "discovered", label: "Discovered" },
  { id: "critical", label: "Critical" },
];

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "dashboard", label: "Панель" },
  { id: "services", label: "Сервисы" },
  { id: "incidents", label: "Инциденты" },
  { id: "audit", label: "Аудит" },
];

export function MockApp() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [events] = useState<MockEvent[]>(mockEvents);
  const [incidents, setIncidents] = useState<MockIncident[]>(mockIncidents);
  const [selectedIncidentId, setSelectedIncidentId] = useState("inc-1");
  const [incidentEventIds, setIncidentEventIds] = useState<Record<string, string[]>>({ "inc-1": ["evt-1", "evt-2"] });
  const [diagnosisMessage, setDiagnosisMessage] = useState("ИИ-диагностика ещё не запускалась в этой сессии.");

  return (
    <main className="app-shell" data-testid="mock-app">
      <aside className="sidebar" aria-label="Основная навигация">
        <div className="brand-mark" aria-label="ZeroOps">
          <span>ZeroOps</span>
        </div>
        {tabs.map((item) => (
          <button key={item.id} className={tab === item.id ? "nav-item active" : "nav-item"} onClick={() => setTab(item.id)} type="button" aria-current={tab === item.id ? "page" : undefined}>
            {item.label}
          </button>
        ))}
        <footer className="app-footer">
          <span>ZeroOps локальный контур</span>
          <span>Docker + host/systemd мониторинг</span>
          <span>ИИ только объясняет, не выполняет команды</span>
        </footer>
      </aside>
      <section className="content-shell">
        {tab === "dashboard" && <MockDashboard events={events} incidents={incidents} />}
        {tab === "services" && <MockServices />}
        {tab === "incidents" && (
          <MockIncidents
            events={events}
            incidents={incidents}
            selectedIncidentId={selectedIncidentId}
            diagnosisMessage={diagnosisMessage}
            incidentEventIds={incidentEventIds}
            onSelect={setSelectedIncidentId}
            onDiagnose={(incidentId) => {
              setSelectedIncidentId(incidentId);
              setDiagnosisMessage("Диагностика завершена: нужна ручная проверка.");
              setIncidents((current) => current.map((incident) => incident.id === incidentId ? { ...incident, needsReview: true, summary: "Безопасный вывод: данных недостаточно для уверенной гипотезы." } : incident));
            }}
            onCreate={(title, eventIds) => {
              const incident = { id: `inc-${Date.now()}`, createdAt: Date.now(), title, status: "open" as const, needsReview: false };
              setIncidents((current) => [incident, ...current]);
              setIncidentEventIds((current) => ({ ...current, [incident.id]: eventIds }));
              setSelectedIncidentId(incident.id);
            }}
          />
        )}
        {tab === "audit" && <MockAudit />}
      </section>
    </main>
  );
}

function MockDashboard({ events, incidents }: { events: MockEvent[]; incidents: MockIncident[] }) {
  const [selectedSignalId, setSelectedSignalId] = useState<string | null>(null);
  const signalServices = useMemo<SignalService[]>(() => {
    return mockServices.map((service) => ({
      id: service.id,
      name: service.name,
      monitoringState: service.monitoringState,
      status: service.status,
      lastSeenAt: service.lastSeenAt,
    }));
  }, []);
  const signalEvents = useMemo<SignalEvent[]>(() => {
    return events.map((event) => ({
      id: event.id,
      service: event.service,
      level: normalizeSeverity(event.level),
      message: event.message,
      createdAt: event.createdAt,
    }));
  }, [events]);
  const signalIncidents = useMemo<Array<SignalIncident & MockIncident>>(() => {
    return incidents.map((incident) => ({
      ...incident,
      title: incident.title,
      status: incident.status,
      needsReview: incident.needsReview,
      service: incident.id === "inc-1" ? "zero:worker" : undefined,
      eventIds: incident.id === "inc-1" ? ["evt-1", "evt-2"] : [],
      severity: incident.id === "inc-1" ? "error" : undefined,
    }));
  }, [incidents]);
  const signals = useMemo(() => {
    return buildSignals({
      now: Date.now(),
      services: signalServices,
      events: signalEvents,
      incidents: signalIncidents,
      diagnoses: [],
    });
  }, [signalEvents, signalIncidents, signalServices]);
  const resolvedSelectedId = chooseSelectedId(signals, selectedSignalId);
  const selectedSignal = signals.find((signal) => signal.id === resolvedSelectedId) ?? null;
  const snapshotTimes = [...mockServices.map((service) => service.lastSeenAt), ...events.map((event) => event.createdAt), ...incidents.map((incident) => incident.createdAt), ...mockAudit.map((entry) => entry.createdAt)];
  const lastSnapshotAt = snapshotTimes.length > 0 ? Math.max(...snapshotTimes) : null;
  const kpis = summarizeKpis({
    activeSignals: signals.length,
    affectedServices: new Set(signals.flatMap((signal) => signal.affectedServices)).size,
    needsReview: signals.filter((signal) => signal.needsReview).length,
    lastSnapshotLabel: lastSnapshotAt == null ? "нет данных" : formatTime(lastSnapshotAt),
  });
  const trustSignal = buildTrustSignal({
    lastSnapshotAt,
    collectorState: mockAudit.find((entry) => entry.action.includes("collector"))?.status ?? "ok",
    lastDiagnosisState: mockAudit.find((entry) => entry.action.includes("diagnos"))?.status ?? (signals.some((signal) => signal.needsReview) ? "needs_review" : null),
    now: Date.now(),
  });
  const detail = selectedSignal ? buildMockSignalDetail(selectedSignal, signalIncidents, signalEvents) : null;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Операционная сводка</p>
          <h1>Состояние контура</h1>
          <p className="muted">Тестовая панель повторяет рабочую очередь сигналов и панель деталей, чтобы e2e не зависели от реального сервера.</p>
        </div>
        <Badge variant="default">Docker socket только для чтения</Badge>
      </header>
      <section className="kpi-grid" aria-label="Ключевые показатели">
        {kpis.map((metric) => (
            <Metric key={metric.title} title={metric.title} value={metric.value} hint={metric.title === "Последний снимок" ? "момент последнего тестового снимка" : "метрика собрана из тестовых сигналов"} />
        ))}
      </section>
      <Card>
        <CardContent>
          <div className="muted">Сигнал доверия: {trustSignal}</div>
        </CardContent>
      </Card>
      <section className="dashboard-workbench ops-workbench">
        <Card className="master-card">
          <CardHeader>
            <CardTitle>Очередь сигналов</CardTitle>
            <CardDescription>Первый релевантный сигнал выбирается автоматически, остальные доступны из очереди.</CardDescription>
          </CardHeader>
          <CardContent>
            {signals.length === 0 ? <p className="empty-state">Активных сигналов пока нет.</p> : null}
            {signals.length > 0 ? (
              <ScrollArea className="master-scroll">
                <div className="page-stack">
                  {signals.map((signal) => {
                    const isSelected = signal.id === resolvedSelectedId;

                    return (
                      <button
                        key={signal.id}
                        type="button"
                        className={`master-row${isSelected ? " selected" : ""}`}
                        aria-label={`сигнал ${signal.title}`}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSignalId(signal.id)}
                      >
                        <span className="master-row-head">
                          <strong>{signal.title}</strong>
                          <Badge variant={severityVariant(signal.severity)}>{severityLabel(signal.severity)}</Badge>
                        </span>
                        <span className="master-row-copy muted">{signal.affectedServices.join(", ")}</span>
                        <span className="master-row-head">
                          <span className="muted">Доказательства: {signal.evidenceCount}</span>
                          {signal.needsReview ? <Badge variant="warning">Нужна проверка</Badge> : <Badge variant="success">ОК</Badge>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            ) : null}
          </CardContent>
        </Card>
        <Card className="detail-card">
          <CardHeader>
            <CardTitle>Причина и evidence</CardTitle>
            <CardDescription>Сводка и evidence видны выше сырого JSON, чтобы это оставалось читабельным для оператора и e2e.</CardDescription>
          </CardHeader>
          <CardContent>
            {!detail ? <p className="empty-state">Выберите сигнал из очереди.</p> : null}
            {detail ? (
              <div className="detail-stack">
                <section>
                  <h3>Вероятная причина:</h3>
                  <p>{detail.reason}</p>
                </section>
                <section>
                  <h3>Почему это важно:</h3>
                  <p>{detail.affectedServicesLabel}</p>
                </section>
                <section>
                  <h3>Проблемные доказательства</h3>
                  <ul className="evidence-list">
                    {detail.evidence.map((entry) => (
                      <li key={entry}>{entry}</li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3>Сырые данные</h3>
                  <pre className="pre-box">{JSON.stringify(detail.rawPayload, null, 2)}</pre>
                </section>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function Metric({ title, value, hint }: { title: string; value: string | number; hint: string }) {
  return <article className="card metric"><p className="eyebrow">{title}</p><div className="metric-value">{value}</div><p className="muted">{hint}</p></article>;
}

function buildMockSignalDetail(signal: OperatorSignal, incidents: Array<SignalIncident & MockIncident>, events: SignalEvent[]) {
  if (signal.source === "incident") {
    const incidentId = signal.id.replace("incident:", "");
    const incident = incidents.find((entry) => entry.id === incidentId);
    const evidenceEvents = events.filter((event) => (incident?.eventIds ?? []).includes(event.id));

    return {
      reason: reasonLabel(signal.reason),
      affectedServicesLabel: formatAffectedServices(signal.affectedServices),
        evidence: evidenceEvents.length > 0 ? evidenceEvents.map(formatEvidence) : ["Связанные тестовые события не попали в текущую выборку, но сигнал уже поднят метаданными инцидента."],
      rawPayload: {
        signal,
        incident,
        events: evidenceEvents,
      },
    };
  }

  const evidenceEvents = events.filter((event) => {
    const serviceName = event.service ?? "неизвестно";
    return event.message === signal.title && signal.affectedServices.includes(serviceName);
  });

  return {
    reason: reasonLabel(signal.reason),
    affectedServicesLabel: formatAffectedServices(signal.affectedServices),
    evidence: evidenceEvents.length > 0 ? evidenceEvents.map(formatEvidence) : ["Сигнал собран как кластер событий; сырые данные показывают только доступные тестовые события."],
    rawPayload: {
      signal,
      events: evidenceEvents,
    },
  };
}

function formatEvidence(event: SignalEvent) {
  return `${event.service ?? "неизвестно"} · ${formatTime(event.createdAt)} · ${event.message}`;
}

function formatAffectedServices(services: string[]) {
  return services.length > 0 ? `Затронутые сервисы: ${services.join(", ")}.` : "Затронутые сервисы пока не определены.";
}

function normalizeSeverity(level: string | null | undefined): SignalSeverity {
  if (level === "critical") return "critical";
  if (level === "error") return "error";
  if (level === "warning") return "warning";
  return "info";
}

function severityVariant(level: SignalSeverity): BadgeProps["variant"] {
  if (level === "critical" || level === "error") return "danger";
  if (level === "warning") return "warning";
  return "default";
}

function severityLabel(level: SignalSeverity) {
  if (level === "critical") return "Критично";
  if (level === "error") return "Ошибка";
  if (level === "warning") return "Предупреждение";
  return "Инфо";
}

function reasonLabel(reason: string) {
  if (reason === "critical_service_incident") return "Инцидент затронул критичный сервис и уже требует ручной проверки.";
  if (reason === "critical_service_evidence") return "У критичного сервиса накапливаются проблемные доказательства без устойчивого диагноза.";
  if (reason === "open_incident") return "Есть открытый инцидент с непогашенными признаками деградации.";
  return "Повторяющиеся проблемные события сформировали очередь сигнала для оператора.";
}

function MockServices() {
  const [filter, setFilter] = useState<ServiceFilter>("all");
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const filteredServices = useMemo(() => mockServices.filter((service) => matchesMockServiceFilter(service, filter)), [filter]);
  const resolvedSelectedId = chooseSelectedId(filteredServices, selectedServiceId);
  const selectedService = filteredServices.find((service) => service.id === resolvedSelectedId) ?? null;
  const detail = useMemo(() => {
    if (!selectedService) return null;
    return buildMockServiceDetail(selectedService, mockEvents, mockIncidents);
  }, [selectedService]);

  return (
    <div className="page-stack">
      <header className="page-header"><div><p className="eyebrow">Автообнаружение</p><h1>Сервисы</h1><p className="muted">Операции управления контейнерами недоступны: только наблюдение в режиме чтения.</p></div></header>
      <div className="filter-chips" role="toolbar" aria-label="Фильтры сервисов">
        {serviceFilters.map((item) => {
          const selected = item.id === filter;
          return (
            <Button
              key={item.id}
              type="button"
              variant={selected ? "default" : "ghost"}
              className={`filter-chip filter-chip-${item.id}${selected ? " selected" : ""}`}
              aria-pressed={selected}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </Button>
          );
        })}
      </div>
      <section className="ops-workbench services-workbench">
        <Card className="master-card">
          <CardHeader>
            <CardTitle>Список сервисов</CardTitle>
            <CardDescription>Тестовый список повторяет рабочий режим списка и панели деталей и не зависит от сервера.</CardDescription>
          </CardHeader>
          <CardContent>
            {filteredServices.length === 0 ? <p className="empty-state">По текущему фильтру сервисов нет.</p> : null}
            {filteredServices.length > 0 ? (
              <ScrollArea className="master-scroll">
                <div className="page-stack">
                  {filteredServices.map((service) => {
                    const selected = service.id === resolvedSelectedId;
                    const rowDetail = buildMockServiceDetail(service, mockEvents, mockIncidents);

                    return (
                      <button
                        key={service.id}
                        type="button"
                        className={`master-row${selected ? " selected" : ""}`}
                        aria-label={`сервис ${service.name}`}
                        aria-pressed={selected}
                        onClick={() => setSelectedServiceId(service.id)}
                      >
                        <span className="master-row-head">
                          <strong>{service.name}</strong>
                          <Badge variant={mockServiceBadgeVariant(service)}>{mockServiceHealthLabel(service)}</Badge>
                        </span>
                        <span className="master-row-copy muted">{labelMonitoring(service.monitoringState)}</span>
                        <span className="master-row-head">
                          <span className="muted">{labelStatus(service.status)}</span>
                          <span className="master-row-summary">{rowDetail.summary.what}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            ) : null}
          </CardContent>
        </Card>
        <Card className="detail-card">
          <CardHeader>
            <CardTitle>Детали сервиса</CardTitle>
            <CardDescription>Сначала смысловое резюме, ниже технический паспорт mock-сервиса.</CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedService || !detail ? <p className="empty-state">Выберите сервис из списка.</p> : null}
            {selectedService && detail ? (
              <div className="detail-stack">
                <section>
                  <h3>Что происходит с сервисом сейчас</h3>
                  <p>{detail.summary.what}</p>
                </section>
                <section>
                  <h3>Почему это важно</h3>
                  <p>{detail.summary.why}</p>
                </section>
                <section>
                  <h3>Последние события и активные сигналы</h3>
                  {detail.highlights.length > 0 ? (
                    <ul className="evidence-list">
                      {detail.highlights.map((entry) => (
                        <li key={entry}>{entry}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">Связанные события, сигналы или инциденты пока не найдены.</p>
                  )}
                </section>
                <section>
                  <h3>Технический паспорт</h3>
                  <dl className="detail-grid">
                    <div><dt>Сервис</dt><dd>{selectedService.name}</dd></div>
                    <div><dt>Мониторинг</dt><dd>{labelMonitoring(selectedService.monitoringState)}</dd></div>
                    <div><dt>Статус контейнера</dt><dd>{labelStatus(selectedService.status)}</dd></div>
                    <div><dt>Состояние здоровья</dt><dd>{mockServiceHealthLabel(selectedService)}</dd></div>
                    <div><dt>Критичность</dt><dd>{selectedService.name.includes("worker") ? "Критичный" : "Обычный"}</dd></div>
                    <div><dt>Образ</dt><dd>{selectedService.image}</dd></div>
                    <div><dt>Порты</dt><dd>{selectedService.ports.join(", ") || "-"}</dd></div>
                    <div><dt>Последний сигнал</dt><dd>{formatTime(selectedService.lastSeenAt)}</dd></div>
                  </dl>
                </section>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function buildMockServiceDetail(service: MockService, events: MockEvent[], incidents: MockIncident[]) {
  const relatedEvents = events.filter((event) => event.service === service.name).slice(0, 3);
  const relatedIncidents = incidents.filter((incident) => incident.title.toLowerCase().includes(service.name.replace("zero:", "").toLowerCase())).slice(0, 2);
  const summary = summarizeMockService(service, relatedEvents, relatedIncidents);
  const highlights = [
    ...relatedEvents.map((event) => `${formatTime(event.createdAt)} · ${event.level.toUpperCase()} · ${event.message}`),
    ...relatedIncidents.map((incident) => `Инцидент · ${incident.title} · ${incident.status === "open" ? "открыт" : "закрыт"}`),
  ];

  return { summary, highlights };
}

function summarizeMockService(service: MockService, events: MockEvent[], incidents: MockIncident[]) {
  const lastEvent = events[0] ?? null;
  const hasIncident = incidents.some((incident) => incident.status === "open");

  if (isProblemMockService(service) && lastEvent) {
    return {
      what: `Что происходит: сервис в состоянии ${mockServiceHealthLabel(service).toLowerCase()}, последнее событие сообщает: ${lastEvent.message}`,
      why: hasIncident ? "Почему это важно: деградация уже отражена в открытом инциденте и требует внимания оператора." : "Почему это важно: деградация может перерасти в пользовательский инцидент.",
    };
  }

  if (isProblemMockService(service)) {
    return {
      what: "Недостаточно данных для вывода причины",
      why: "Почему это важно: mock-сервис уже выглядит проблемным по статусу, но подтверждающих событий недостаточно.",
    };
  }

  if (service.status === "running") {
    return {
      what: "Активных проблем не найдено",
      why: "Почему это важно: сервис выглядит стабильным, но деталь всё равно нужна для быстрого операционного просмотра.",
    };
  }

  return {
    what: "Статус неизвестен",
    why: "Почему это важно: без достоверного статуса нельзя уверенно оценить влияние сервиса.",
  };
}

function matchesMockServiceFilter(service: MockService, filter: ServiceFilter) {
  if (filter === "all") return true;
  if (filter === "problem") return isProblemMockService(service);
  if (filter === "monitored") return service.monitoringState === "monitored";
  if (filter === "discovered") return service.monitoringState === "discovered";
  return service.name.includes("worker");
}

function isProblemMockService(service: MockService) {
  return ["error", "exited", "unhealthy", "warning", "restarting"].some((token) => service.status.toLowerCase().includes(token));
}

function mockServiceBadgeVariant(service: MockService): BadgeProps["variant"] {
  if (service.name.includes("worker") || isProblemMockService(service)) return "danger";
  if (service.monitoringState === "discovered") return "warning";
  return "success";
}

function mockServiceHealthLabel(service: MockService) {
  if (service.status === "running") return "Здоров";
  if (service.status === "restarting") return "Перезапускается";
  if (service.status === "exited") return "Остановлен";
  return "Неизвестно";
}

function EventsTable({ events }: { events: MockEvent[] }) {
  return <div className="card table-wrap"><h2>Последние события</h2><table><thead><tr><th>Время</th><th>Сервис</th><th>Уровень</th><th>Сообщение</th></tr></thead><tbody>{events.map((event) => <tr key={event.id}><td>{formatTime(event.createdAt)}</td><td>{event.service}</td><td><span className={`pill ${event.level}`}>{event.level === "error" ? "Ошибка" : event.level === "warning" ? "Предупреждение" : "Инфо"}</span></td><td>{shortText(event.message, 120)}</td></tr>)}</tbody></table></div>;
}

function MockIncidents({
  events,
  incidents,
  selectedIncidentId,
  diagnosisMessage,
  incidentEventIds,
  onSelect,
  onDiagnose,
  onCreate,
}: {
  events: MockEvent[];
  incidents: MockIncident[];
  selectedIncidentId: string;
  diagnosisMessage: string;
  incidentEventIds: Record<string, string[]>;
  onSelect: (id: string) => void;
  onDiagnose: (id: string) => void;
  onCreate: (title: string, eventIds: string[]) => void;
}) {
  const [draftTitle, setDraftTitle] = useState("");
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);
  const resolvedSelectedIncidentId = chooseSelectedId(incidents, selectedIncidentId);
  const selected = incidents.find((incident) => incident.id === resolvedSelectedIncidentId) ?? null;
  const selectedEvidencePreview = events.filter((event) => selectedEventIds.includes(event.id));
  const selectedIncidentEvents = events.filter((event) => selected && (incidentEventIds[selected.id] ?? []).includes(event.id));
  const canCreate = draftTitle.trim().length > 0 && selectedEventIds.length >= 2;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreate) return;
    onCreate(draftTitle.trim(), selectedEventIds);
    setDraftTitle("");
    setSelectedEventIds([]);
  }

  function toggleEvent(eventId: string, checked: boolean) {
    setSelectedEventIds((current) => {
      if (checked) return current.includes(eventId) ? current : [...current, eventId];
      return current.filter((id) => id !== eventId);
    });
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Строгий JSON</p>
          <h1>Инциденты</h1>
          <p className="muted">Тестовый экран повторяет сбор доказательств, список и детали без обращения к серверу.</p>
        </div>
      </header>
      <section className="ops-workbench incidents-workbench">
        <Card className="master-card incident-builder-card">
          <CardHeader>
          <CardTitle>Собрать доказательства</CardTitle>
            <CardDescription>Выберите минимум два события и затем создайте инцидент.</CardDescription>
          </CardHeader>
          <CardContent className="detail-stack">
            <form className="form-grid" onSubmit={submit}>
              <input value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} name="title" placeholder="Название инцидента" required />
              <button type="submit" disabled={!canCreate}>Создать инцидент</button>
            </form>
            <ScrollArea className="master-scroll">
              <div className="page-stack">
                {events.map((event) => {
                  const checked = selectedEventIds.includes(event.id);
                  return (
                    <label key={event.id} className={`master-row${checked ? " selected" : ""}`}>
                      <span className="master-row-head">
                        <input type="checkbox" checked={checked} onChange={(input) => toggleEvent(event.id, input.target.checked)} />
                        <span className={`pill ${event.level}`}>{event.level}</span>
                      </span>
                      <span className="master-row-head">
                        <strong>{event.service}</strong>
                        <span className="muted">{formatTime(event.createdAt)}</span>
                      </span>
                      <span className="master-row-copy">{event.message}</span>
                    </label>
                  );
                })}
              </div>
            </ScrollArea>
            <section>
              <div className="master-row-head">
                <h3>Выбранные доказательства</h3>
                <span className="pill info">{selectedEvidencePreview.length}</span>
              </div>
              {selectedEvidencePreview.length === 0 ? <p className="empty-state">Выберите минимум два события для создания инцидента.</p> : null}
              {selectedEvidencePreview.length > 0 ? (
                <ul className="evidence-list">
                  {selectedEvidencePreview.map((event) => (
                    <li key={event.id}>{event.service} · {event.level} · {formatTime(event.createdAt)} · {event.message}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          </CardContent>
        </Card>
        <Card className="master-card">
          <CardHeader>
            <CardTitle>Инциденты</CardTitle>
            <CardDescription>Список всегда видим рядом со сбором доказательств, а первый инцидент выбирается автоматически.</CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollArea className="master-scroll">
              <div className="page-stack">
                {incidents.map((incident) => {
                  const selectedRow = incident.id === resolvedSelectedIncidentId;
                  const linkedEvents = events.filter((event) => (incidentEventIds[incident.id] ?? []).includes(event.id));
                  const services = [...new Set(linkedEvents.map((event) => event.service))];
                  const servicesLabel = services.length > 0 ? `Сервисы: ${services.join(", ")}` : "Сервисы: не определены по текущим данным";
                  const eventCountLabel = linkedEvents.length > 0 ? `Событий: ${linkedEvents.length}` : "Событий: не определено";

                  return (
                    <button
                      key={incident.id}
                      type="button"
                      className={`master-row${selectedRow ? " selected" : ""}`}
                      aria-label={`инцидент ${incident.title}`}
                      aria-pressed={selectedRow}
                      onClick={() => onSelect(incident.id)}
                    >
                      <span className="master-row-head">
                        <strong>{incident.title}</strong>
                        <span className={`pill ${incident.needsReview ? "needs_review" : "ok"}`}>{incident.status}</span>
                      </span>
                      <span className="master-row-head">
                        <span className="muted">Нужна проверка (needs_review): {incident.needsReview ? "true" : "false"}</span>
                        <span className="muted">{formatTime(incident.createdAt)}</span>
                      </span>
                      <span className="master-row-copy muted">{servicesLabel}</span>
                      <span className="master-row-copy muted">{eventCountLabel}</span>
                      <span>{incident.summary ?? "Диагностика ещё не запускалась."}</span>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
        <Card className="detail-card diagnosis-card">
          <CardHeader>
            <CardTitle>Детали инцидента</CardTitle>
            <CardDescription>Сначала сводка, доказательства и безопасная диагностика, ниже сырые данные.</CardDescription>
          </CardHeader>
          <CardContent>
            {!selected ? <p className="empty-state">Выберите инцидент.</p> : null}
            {selected ? (
              <div className="detail-stack">
                <section>
                  <div className="master-row-head">
                    <h3>Сводка</h3>
                    <button type="button" onClick={() => onDiagnose(selected.id)}>Запустить диагностику</button>
                  </div>
                  <p><strong>{selected.title}</strong></p>
                  <p>Статус: {selected.status}</p>
                  <p>Нужна проверка (needs_review): {selected.needsReview ? "true" : "false"}</p>
                  <p>{selected.summary ?? "Диагностика ещё не запускалась"}</p>
                </section>
                <section>
                  <h3>Доказательства</h3>
                  {selectedIncidentEvents.length === 0 ? <p className="muted">Связанные доказательства пока не найдены.</p> : null}
                  {selectedIncidentEvents.length > 0 ? (
                    <ul className="evidence-list">
                      {selectedIncidentEvents.map((event) => (
                        <li key={event.id}>{event.service} · {event.level} · {formatTime(event.createdAt)} · {event.message}</li>
                      ))}
                    </ul>
                  ) : null}
                </section>
                <section>
                  <h3>AI диагностика</h3>
                  <p>{selected.summary ?? "Диагностика ещё не запускалась"}</p>
                  <p>Уверенность: low</p>
                  <p>Нужна проверка (needs_review): {selected.needsReview ? "true" : "false"}</p>
                  <p>{selected.needsReview ? diagnosisMessage : "Диагностика ещё не запускалась"}</p>
                </section>
                <section>
                  <h3>Сырые данные</h3>
                  <pre className="pre-box">{JSON.stringify({ incident: selected, events: selectedIncidentEvents }, null, 2)}</pre>
                </section>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function MockAudit() {
  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);
  const resolvedSelectedAuditId = chooseSelectedId(mockAudit, selectedAuditId);
  const selectedAudit = mockAudit.find((entry) => entry.id === resolvedSelectedAuditId) ?? null;
  const selectedDetail = selectedAudit ? buildMockAuditDetail(selectedAudit) : null;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Контроль качества</p>
          <h1>Аудит</h1>
          <p className="muted">Журнал доверия показывает, что именно проверил collector или системная диагностика и почему запись требует внимания.</p>
        </div>
      </header>
      <section className="ops-workbench audit-workbench">
        <Card className="master-card">
          <CardHeader>
            <CardTitle>Журнал аудита</CardTitle>
            <CardDescription>Тестовый экран повторяет рабочий master-detail сценарий без зависимости от сервера.</CardDescription>
          </CardHeader>
          <CardContent>
            {mockAudit.length === 0 ? <p className="empty-state">Аудит пока пуст.</p> : null}
            {mockAudit.length > 0 ? (
              <ScrollArea className="master-scroll">
                <div className="page-stack">
                  {mockAudit.map((entry) => {
                    const selected = entry.id === resolvedSelectedAuditId;

                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className={`master-row${selected ? " selected" : ""}`}
                        aria-label={`запись аудита ${entry.action}`}
                        aria-pressed={selected}
                        onClick={() => setSelectedAuditId(entry.id)}
                      >
                        <span className="master-row-head">
                          <strong>{entry.action}</strong>
                          <Badge variant={entry.status === "ok" ? "success" : entry.status === "error" ? "danger" : "warning"}>{entry.status === "needs_review" ? "Нужна проверка" : entry.status === "error" ? "Ошибка" : "ОК"}</Badge>
                        </span>
                        <span className="master-row-head">
                          <span className="muted">{formatTime(entry.createdAt)}</span>
                          <span className="muted">{entry.durationMs} мс</span>
                        </span>
                        <span className="master-row-head">
                          <span>{entry.actorType === "collector" ? "Collector" : entry.actorType === "system" ? "Система" : "Пользователь"}</span>
                          <span className="muted">ID запроса: {entry.requestId}</span>
                        </span>
                        <span className="master-row-copy muted">{formatTime(entry.createdAt)} · {entry.action} · {entry.status} · {entry.actorType} · {entry.durationMs} мс · {entry.requestId}</span>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            ) : null}
          </CardContent>
        </Card>
        <Card className="detail-card">
          <CardHeader>
            <CardTitle>Детали записи аудита</CardTitle>
            <CardDescription>Сначала смысловая сводка, затем контекст запроса и сырые данные.</CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedAudit || !selectedDetail ? <p className="empty-state">Выберите запись аудита.</p> : null}
            {selectedAudit && selectedDetail ? (
              <div className="detail-stack">
                <section>
                  <h3>Что проверено</h3>
                  <p>{selectedDetail.checked}</p>
                </section>
                <section>
                  <h3>Итог</h3>
                  <p>{selectedDetail.outcome}</p>
                </section>
                <section>
                  <h3>Контекст запроса</h3>
                  <dl className="detail-grid">
                    <div><dt>Статус</dt><dd>{selectedAudit.status === "needs_review" ? "Нужна проверка" : selectedAudit.status === "error" ? "Ошибка" : "ОК"}</dd></div>
                    <div><dt>Актор</dt><dd>{selectedAudit.actorType === "collector" ? "Collector" : selectedAudit.actorType === "system" ? "Система" : "Пользователь"}</dd></div>
                    <div><dt>Длительность</dt><dd>{selectedAudit.durationMs} мс</dd></div>
                    <div><dt>ID запроса</dt><dd>{selectedAudit.requestId}</dd></div>
                    <div><dt>Время</dt><dd>{formatTime(selectedAudit.createdAt)}</dd></div>
                    <div><dt>Причина проверки</dt><dd>{selectedDetail.reason}</dd></div>
                  </dl>
                </section>
                <section>
                  <h3>Сырые данные</h3>
                  <pre className="pre-box">{JSON.stringify(selectedDetail.raw, null, 2)}</pre>
                </section>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function buildMockAuditDetail(entry: typeof mockAudit[number]) {
  const raw = buildMockAuditRaw(entry);
  const inputSummary = Object.entries(raw.input).map(([key, value]) => `${key}: ${String(value)}`).join(", ") || "нет данных";
  const outputSummary = Object.entries(raw.output).map(([key, value]) => `${key}: ${String(value)}`).join(", ") || "нет данных";
  const reason = typeof raw.output.review_reason === "string"
    ? raw.output.review_reason
    : entry.status === "needs_review"
      ? "Система пометила результат как требующий ручной проверки."
      : entry.status === "error"
        ? "Запись аудита завершилась ошибкой выполнения."
      : "Дополнительных причин для ручной проверки не зафиксировано.";

  const outcome = entry.status === "ok"
    ? `Проверка завершилась успешно. Выход: ${outputSummary}.`
    : entry.status === "error"
      ? `Проверка завершилась ошибкой. Выход: ${outputSummary}.`
      : `Результат требует ручной проверки. Выход: ${outputSummary}.`;

  return {
    checked: entry.action === "collector.ingestSnapshot"
      ? `Collector зафиксировал снимок сервисов и событий. Вход: ${inputSummary}.`
      : `Система запустила диагностику по инциденту. Вход: ${inputSummary}.`,
    outcome,
    reason,
    raw,
  };
}

function buildMockAuditRaw(entry: typeof mockAudit[number]) {
  if (entry.action === "collector.ingestSnapshot") {
    return {
      input: { services: 3 },
      output: {
        snapshotId: "snapshot_mock_1",
        servicesCreated: 0,
        servicesUpdated: 3,
        eventsCreated: 2,
        problemCount: 2,
      },
    };
  }

  if (entry.status === "error") {
    return {
      input: { requestId: entry.requestId, incidentId: "inc-1", stage: "persist_audit_record" },
      output: {
        error: "AUDIT_WRITE_FAILED",
        message: "Не удалось сохранить запись аудита после диагностики.",
      },
    };
  }

  return {
    input: { incidentId: "inc-1", evidenceCount: 2 },
    output: {
      diagnosisId: "diag_mock_1",
      needs_review: true,
      review_reason: "INSUFFICIENT_EVIDENCE",
    },
  };
}

function labelMonitoring(value: string) {
  if (value === "monitored") return "Мониторится";
  if (value === "muted") return "Заглушен";
  if (value === "ignored") return "Игнорируется";
  return "Обнаружен";
}

function labelStatus(value: string) {
  if (value === "running") return "Работает";
  if (value === "restarting") return "Перезапускается";
  if (value === "exited") return "Остановлен";
  return value;
}
