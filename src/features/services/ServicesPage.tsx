import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { chooseSelectedId } from "../shared/masterDetail";
import { formatTime } from "../../lib/format";

type MonitoringState = "discovered" | "monitored" | "muted" | "ignored";
type ServiceFilter = "all" | "problem" | "monitored" | "discovered" | "critical";
type ServiceDoc = Doc<"services">;
type EventDoc = Doc<"events">;

const serviceFilters: Array<{ id: ServiceFilter; label: string }> = [
  { id: "all", label: "Все" },
  { id: "problem", label: "Проблемные" },
  { id: "monitored", label: "Monitored" },
  { id: "discovered", label: "Discovered" },
  { id: "critical", label: "Critical" },
];

export function ServicesPage() {
  const [filter, setFilter] = useState<ServiceFilter>("all");
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [pendingServiceId, setPendingServiceId] = useState<Id<"services"> | null>(null);
  const services = (useQuery(api.services.list, { limit: 200 }) ?? []) as ServiceDoc[];
  const events = (useQuery(api.events.list, { limit: 200 }) ?? []) as EventDoc[];
  const setMonitoring = useMutation(api.services.setMonitoring);

  const filteredServices = useMemo(() => services.filter((s) => matchesFilter(s, filter)), [filter, services]);
  const resolvedSelectedId = chooseSelectedId(filteredServices.map((s) => ({ id: s._id })), selectedServiceId);
  const selectedService = filteredServices.find((s) => s._id === resolvedSelectedId) ?? null;
  const serviceEvents = useMemo(() => {
    if (!selectedService) return [];
    return events.filter((e) => e.service === selectedService.name).slice(0, 5);
  }, [events, selectedService]);

  async function update(serviceId: Id<"services">, state: MonitoringState) {
    if (pendingServiceId === serviceId) return;
    setPendingServiceId(serviceId);
    try {
      await setMonitoring({ serviceId, monitoringState: state, reason: `UI: ${labelMonitoring(state)}` });
    } finally {
      setPendingServiceId((c) => (c === serviceId ? null : c));
    }
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Автообнаружение</p>
          <h1>Сервисы</h1>
        </div>
      </header>
      <div className="filter-chips" role="toolbar">
        {serviceFilters.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`filter-chip filter-chip-${item.id}${item.id === filter ? " selected" : ""}`}
            aria-pressed={item.id === filter}
            onClick={() => setFilter(item.id)}
          >{item.label}</button>
        ))}
      </div>
      <section className="ops-workbench">
        <div className="master-card">
          <div className="ui-card-header"><h2 className="ui-card-title">Список сервисов</h2></div>
          <div className="ui-card-content">
            {filteredServices.length === 0 ? <p className="empty-state">Нет сервисов по фильтру.</p> : null}
            {filteredServices.length > 0 ? (
              <div className="svc-list">
                {filteredServices.map((svc) => {
                  const sel = svc._id === resolvedSelectedId;
                  return (
                    <button
                      key={svc._id}
                      type="button"
                      className={`svc-item${sel ? " selected" : ""}`}
                      onClick={() => setSelectedServiceId(svc._id)}
                    >
                      <span className={`svc-dot status-${dotHealth(svc)}`} />
                      <span className="svc-info">
                        <span className="svc-name">{svc.name}</span>
                        <span className={`svc-meta ${dotHealth(svc)}`}>
                          {labelHealth(svc)}{svc.source ? ` · ${svc.source === "host" ? "systemd" : "docker"}` : ""}{svc.composeProject ? ` · ${svc.composeProject}` : ""}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
        <div className="detail-card">
          <div className="ui-card-header"><h2 className="ui-card-title">Детали сервиса</h2></div>
          <div className="ui-card-content">
            {!selectedService ? <p className="empty-state">Выберите сервис из списка.</p> : (
              <div className="detail-stack">
                <h3 className="svc-detail-title">{selectedService.name}</h3>
                <section>
                  <dl className="detail-grid">
                    <div><dt>Источник</dt><dd>{selectedService.source === "host" ? "systemd" : selectedService.source === "docker" ? "Docker" : selectedService.source ?? "-"}</dd></div>
                    <div><dt>Мониторинг</dt><dd>{labelMonitoring(selectedService.monitoringState)}</dd></div>
                    <div><dt>Статус</dt><dd>{labelStatus(selectedService.lastStatus)}</dd></div>
                    <div><dt>Здоровье</dt><dd>{labelHealthFull(selectedService.health)}</dd></div>
                    <div><dt>Критичность</dt><dd>{selectedService.criticality === "critical" ? "Критичный" : "Обычный"}</dd></div>
                    <div><dt>Проект</dt><dd>{selectedService.composeProject ?? "-"}</dd></div>
                    <div><dt>Образ</dt><dd>{selectedService.image ?? "-"}</dd></div>
                    <div><dt>Порты</dt><dd>{selectedService.ports.length > 0 ? selectedService.ports.join(", ") : "-"}</dd></div>
                    <div><dt>Сигнал</dt><dd>{formatTime(selectedService.lastSeenAt)}</dd></div>
                  </dl>
                </section>
                {serviceEvents.length > 0 ? (
                  <section>
                    <h3>События</h3>
                    <ul className="evidence-list">
                      {serviceEvents.map((e) => (
                        <li key={e._id}><strong>{e.level}</strong> {formatTime(e.createdAt)} — {e.message}</li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                <section>
                  <h3>Действия</h3>
                  <div className="inline-actions">
                    {selectedService.monitoringState !== "monitored" ? (
                      <button type="button" disabled={pendingServiceId === selectedService._id} onClick={() => update(selectedService._id, "monitored")}>Мониторить</button>
                    ) : null}
                    {selectedService.monitoringState !== "muted" ? (
                      <button type="button" className="ghost-button" disabled={pendingServiceId === selectedService._id} onClick={() => update(selectedService._id, "muted")}>Заглушить</button>
                    ) : null}
                    {selectedService.monitoringState !== "ignored" ? (
                      <button type="button" className="ghost-button" disabled={pendingServiceId === selectedService._id} onClick={() => update(selectedService._id, "ignored")}>Игнорировать</button>
                    ) : null}
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function matchesFilter(svc: ServiceDoc, f: ServiceFilter) {
  if (f === "all") return true;
  if (f === "problem") return isProblem(svc);
  if (f === "monitored") return svc.monitoringState === "monitored";
  if (f === "discovered") return svc.monitoringState === "discovered";
  return svc.criticality === "critical";
}

function isProblem(svc: ServiceDoc) {
  const s = `${svc.lastStatus ?? ""} ${svc.health ?? ""} ${svc.monitoringState}`.toLowerCase();
  return ["error", "exited", "unhealthy", "warning", "restarting"].some((t) => s.includes(t));
}

function dotHealth(svc: ServiceDoc) {
  if (isProblem(svc) || svc.criticality === "critical") return "error";
  if (svc.health === "warning") return "warning";
  if (svc.health === "healthy" || svc.lastStatus === "running") return "healthy";
  if (svc.monitoringState === "discovered") return "discovered";
  return "unknown";
}

function labelHealth(svc: ServiceDoc) {
  if (svc.health === "unhealthy") return "Нездоров";
  if (svc.health === "healthy") return "Здоров";
  if (svc.lastStatus === "running") return "Работает";
  if (svc.lastStatus === "restarting") return "Перезапуск";
  if (svc.lastStatus === "exited") return "Остановлен";
  return "Неизвестно";
}

function labelMonitoring(v: MonitoringState) {
  if (v === "monitored") return "Мониторится";
  if (v === "muted") return "Заглушен";
  if (v === "ignored") return "Игнорируется";
  return "Обнаружен";
}

function labelStatus(v: string | undefined) {
  if (v === "running") return "Работает";
  if (v === "restarting") return "Перезапускается";
  if (v === "exited") return "Остановлен";
  return "Неизвестно";
}

function labelHealthFull(v: string | undefined) {
  if (v === "healthy") return "Здоров";
  if (v === "unhealthy") return "Нездоров";
  if (v === "warning") return "Предупреждение";
  if (v === "error") return "Ошибка";
  return "Неизвестно";
}
