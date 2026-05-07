import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { formatTime } from "../../lib/format";

export function EventsPage() {
  const [filterLevel, setFilterLevel] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<Set<Id<"events">>>(new Set());
  const [draftTitle, setDraftTitle] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const events = (useQuery(api.events.list, { level: (filterLevel || undefined) as any, limit: 200 }) ?? []) as Array<Doc<"events">>;
  const createIncident = useMutation(api.incidents.create);

  function toggleId(id: Id<"events">) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function handleCreate() {
    if (selectedIds.size < 2 || !draftTitle.trim()) return;
    setMessage(null);
    try {
      const r = await createIncident({ title: draftTitle.trim(), eventIds: Array.from(selectedIds) });
      setMessage(`Создан: ${r.incidentId}`);
      setSelectedIds(new Set());
      setDraftTitle("");
    } catch (e) {
      setMessage(`Ошибка: ${e}`);
    }
  }

  const preview = events.filter((e) => selectedIds.has(e._id));

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Оперативный поток</p>
          <h1>События</h1>
        </div>
      </header>
      <section className="ops-workbench events-workbench">
        <div className="master-card">
          <div className="ui-card-header"><h2 className="ui-card-title">Таймлайн</h2></div>
          <div className="ui-card-content">
            <div className="filter-chips">
              <button type="button" className={`filter-chip filter-chip-all${!filterLevel ? " selected" : ""}`} onClick={() => setFilterLevel("")}>Все</button>
              <button type="button" className={`filter-chip filter-chip-monitored${filterLevel === "info" ? " selected" : ""}`} onClick={() => setFilterLevel("info")}>Info</button>
              <button type="button" className={`filter-chip filter-chip-problem${filterLevel === "warning" ? " selected" : ""}`} onClick={() => setFilterLevel("warning")}>Warning</button>
              <button type="button" className={`filter-chip filter-chip-critical${filterLevel === "error" ? " selected" : ""}`} onClick={() => setFilterLevel("error")}>Error</button>
            </div>
            <div className="tl-view">
              {events.length === 0 ? <p className="empty-state">Нет событий.</p> : null}
              {events.map((evt) => {
                const sel = selectedIds.has(evt._id);
                return (
                  <label key={evt._id} className={`tl-row${sel ? " selected" : ""}`}>
                    <span className="tl-cell-time">{formatTime(evt.createdAt)}</span>
                    <span className={`tl-cell-level ${evt.level}`}>{evt.level}</span>
                    <span className="tl-cell-service">{evt.service}</span>
                    <span className="tl-cell-msg">{evt.message}</span>
                    <input type="checkbox" checked={sel} onChange={() => toggleId(evt._id)} />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
        <div className="detail-card">
          <div className="ui-card-header"><h2 className="ui-card-title">Создать инцидент</h2></div>
          <div className="ui-card-content">
            {selectedIds.size < 2 ? (
              <p className="empty-state">Отметьте 2+ события в таймлайне, чтобы создать инцидент.</p>
            ) : (
              <div className="detail-stack">
                <div className="panel-title-row">
                  <h3>Выбрано событий</h3>
                  <span className="pill">{selectedIds.size}</span>
                </div>
                <input name="title" placeholder="Название инцидента" value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
                <button type="button" disabled={!draftTitle.trim()} onClick={handleCreate}>Создать инцидент</button>
                <section>
                  <h3>Выбранные события</h3>
                  <ul className="evidence-list">
                    {preview.map((e) => <li key={e._id}><strong>{e.service}</strong> · {e.level} · {e.message}</li>)}
                  </ul>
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
