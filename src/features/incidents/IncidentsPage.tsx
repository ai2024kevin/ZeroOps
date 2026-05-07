import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { chooseSelectedId } from "../shared/masterDetail";
import { formatTime } from "../../lib/format";
import { downloadIncidentExport } from "./exportIncident";

type IncidentDetail = {
  incident: Doc<"incidents">;
  events: Array<Doc<"events">>;
  diagnoses: Array<Doc<"diagnoses">>;
};
type IncidentRow = Doc<"incidents"> & { eventCount: number; affectedServices: string[] };

export function IncidentsPage() {
  const incidents = (useQuery(api.incidents.list, { limit: 50 }) ?? []) as IncidentRow[];
  const createIncident = useMutation(api.incidents.create);
  const deleteIncident = useMutation(api.incidents.remove);
  const runDiagnosis = useAction(api.diagnoses.runForIncident);
  const [selectedId, setSelectedId] = useState<Id<"incidents"> | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const rows = useMemo(() => incidents.map((i) => ({ ...i, id: i._id })), [incidents]);
  const resolvedId = chooseSelectedId(rows, selectedId) as Id<"incidents"> | null;

  useEffect(() => {
    if (resolvedId !== selectedId) setSelectedId(resolvedId);
  }, [resolvedId, selectedId]);

  const selected = useQuery(api.incidents.get, resolvedId ? { incidentId: resolvedId } : "skip") as IncidentDetail | null | undefined;
  const diag = selected?.diagnoses[0]?.diagnosis as Record<string, unknown> | undefined;
  const diagSummary = (diag?.root_cause_hypothesis as string) ?? selected?.incident.summary ?? "Диагностика не запускалась";

  async function diagnose(id: Id<"incidents">) {
    setMessage("Диагностика...");
    const r = await runDiagnosis({ incidentId: id });
    setMessage(r.needsReview ? "Нужна проверка." : "Готово.");
  }

  async function handleDelete(id: Id<"incidents">) {
    if (!confirm("Удалить инцидент?")) return;
    await deleteIncident({ incidentId: id });
    if (selectedId === id) setSelectedId(null);
  }

  function handleExport(format: "json" | "csv") {
    if (!selected) return;
    downloadIncidentExport(selected, format);
    setExportOpen(false);
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Управление</p>
          <h1>Инциденты</h1>
        </div>
      </header>
      <section className="ops-workbench incidents-workbench">
        <div className="master-card">
          <div className="ui-card-header"><h2 className="ui-card-title">Инциденты</h2></div>
          <div className="ui-card-content">
            {rows.length === 0 ? <p className="empty-state">Инцидентов нет.</p> : (
              <div className="svc-list">
                {rows.map((inc) => {
                  const sel = inc.id === resolvedId;
                  return (
                    <button key={inc.id} type="button" className={`svc-item${sel ? " selected" : ""}`} onClick={() => setSelectedId(inc.id as Id<"incidents">)}>
                      <span className={`svc-dot status-${inc.needsReview ? "warning" : "healthy"}`} />
                      <span className="svc-info">
                        <span className="svc-name">{inc.title}</span>
                        <span className="svc-meta">{inc.status} · {inc.eventCount} соб. · {formatTime(inc.createdAt)}</span>
                        <span className="svc-meta">{inc.summary}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <div className="detail-card">
          <div className="ui-card-header">
            <div className="panel-title-row">
              <h2 className="ui-card-title">Детали инцидента</h2>
              <div className="panel-actions">
                {selected ? (
                  <div className="export-menu">
                    <button type="button" onClick={() => setExportOpen((open) => !open)}>Экспорт</button>
                    {exportOpen ? (
                      <div className="export-menu-list">
                        <button type="button" onClick={() => handleExport("json")}>Export JSON</button>
                        <button type="button" onClick={() => handleExport("csv")}>Export CSV</button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {resolvedId ? <button type="button" onClick={() => handleDelete(resolvedId)}>Удалить</button> : null}
              </div>
            </div>
          </div>
          <div className="ui-card-content">
            {!selected ? <p className="empty-state">Выберите инцидент.</p> : (
              <div className="detail-stack">
                <section className="ai-section">
                  <div className="panel-title-row">
                    <h3>AI диагностика</h3>
                    {!selected?.diagnoses?.length ? <button type="button" onClick={() => diagnose(selected!.incident._id)}>Запустить</button> : null}
                  </div>
                  <p>{diagSummary}</p>
                  {diag?.confidence ? <p className="muted">Уверенность: {String(diag.confidence)}</p> : null}
                  {diag?.needs_review ? <span className="pill warning">Нужна проверка</span> : null}
                  {Array.isArray(diag?.next_steps) ? (
                    <ul className="evidence-list">
                      {diag.next_steps.map((s, i) => <li key={i}>{String(s)}</li>)}
                    </ul>
                  ) : null}
                </section>
                <section>
                  <h3>Сводка</h3>
                  <p><strong>{selected.incident.title}</strong></p>
                  <p>Статус: {selected.incident.status}</p>
                  <p>{selected.incident.summary ?? "Нет сводки."}</p>
                </section>
                <section>
                  <h3>Доказательства</h3>
                  {selected.events.length === 0 ? <p className="muted">Нет событий.</p> : (
                    <ul className="evidence-list">
                      {selected.events.map((e) => (
                        <li key={e._id}><strong>{e.service}</strong> · {e.level} · {formatTime(e.createdAt)} · {e.message}</li>
                      ))}
                    </ul>
                  )}
                </section>
                <section>
                  <h3>Сырые данные</h3>
                  <pre className="pre-box">{JSON.stringify({ incident: selected.incident, events: selected.events, diagnoses: selected.diagnoses }, null, 2)}</pre>
                </section>
              </div>
            )}
            {message ? <div className="detail-toast">{message}</div> : null}
          </div>
        </div>
      </section>
    </div>
  );
}
