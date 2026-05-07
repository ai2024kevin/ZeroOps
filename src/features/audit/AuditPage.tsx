import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { chooseSelectedId } from "../shared/masterDetail";
import { formatTime } from "../../lib/format";

type AuditEntry = Doc<"auditRuns"> & { id: string };

function describe(entry: AuditEntry): { title: string; summary: string; detail: string } {
  const input = entry.input as Record<string, unknown> | null;
  const output = entry.output as Record<string, unknown> | null;

  if (entry.action === "events.create" && input) {
    const svc = String(input.service ?? "?");
    const msg = String(input.message ?? "");
    return {
      title: `Событие: ${svc}`,
      summary: `${svc} — ${msg}`,
      detail: `Сервис ${svc} отправил событие уровня ${input.level ?? "info"}. Сообщение: «${msg}».`,
    };
  }

  if (entry.action === "incidents.create" && input) {
    const title = String(input.title ?? "?");
    const count = input.eventCount ?? 0;
    return {
      title: `Инцидент: ${title}`,
      summary: `«${title}» из ${count} событий`,
      detail: `Создан инцидент «${title}» на основе ${count} связанных событий.`,
    };
  }

  if (entry.action === "incidents.remove" && input) {
    return {
      title: "Удаление инцидента",
      summary: `ID: ${String(input.incidentId ?? "").slice(0, 16)}…`,
      detail: "Инцидент и все его диагностики удалены.",
    };
  }

  if (entry.action === "diagnoses.run" && output) {
    const needsReview = output.needsReview;
    return {
      title: "AI-диагностика",
      summary: needsReview ? "Нужна проверка" : "Готово",
      detail: needsReview
        ? "Диагностика завершена с низкой уверенностью. Рекомендуется ручная проверка и сбор дополнительных данных."
        : "Диагностика завершена. Гипотеза сформирована.",
    };
  }

  if (entry.action === "collector.ingestSnapshot" && input) {
    const svcs = (input as any)?.services?.length ?? "?";
    return {
      title: "Сборка снапшота",
      summary: `${svcs} сервисов`,
      detail: `Коллектор зафиксировал состояние ${svcs} сервисов.`,
    };
  }

  return {
    title: entry.action,
    summary: entry.status,
    detail: `${entry.action} — ${entry.status}`,
  };
}

export function AuditPage() {
  const audit = (useQuery(api.audit.list, { limit: 200 }) ?? []) as Array<AuditEntry>;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = useMemo(() => audit.map((e) => ({ ...e, id: e._id })), [audit]);
  const resolvedId = chooseSelectedId(rows, selectedId);
  const selected = rows.find((e) => e.id === resolvedId) ?? null;
  const desc = selected ? describe(selected) : null;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="eyebrow">Журнал операций</p>
          <h1>Аудит</h1>
        </div>
      </header>
      <section className="ops-workbench audit-workbench">
        <div className="master-card">
          <div className="ui-card-header"><h2 className="ui-card-title">Журнал</h2></div>
          <div className="ui-card-content">
            {rows.length === 0 ? <p className="empty-state">Журнал пуст.</p> : (
              <div className="svc-list">
                {rows.map((entry) => {
                  const sel = entry.id === resolvedId;
                  const d = describe(entry);
                  return (
                    <button key={entry.id} type="button" className={`svc-item${sel ? " selected" : ""}`} onClick={() => setSelectedId(entry.id)}>
                      <span className={`svc-dot status-${entry.status === "ok" ? "healthy" : entry.status === "error" ? "error" : "warning"}`} />
                      <span className="svc-info">
                        <span className="svc-name">{d.title}</span>
                        <span className="svc-meta">{d.summary} · {formatTime(entry.createdAt)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <div className="detail-card">
          <div className="ui-card-header"><h2 className="ui-card-title">Детали операции</h2></div>
          <div className="ui-card-content">
            {!selected || !desc ? <p className="empty-state">Выберите запись.</p> : (
              <div className="detail-stack">
                <section>
                  <h3>{desc.title}</h3>
                  <p>{desc.detail}</p>
                  <dl className="detail-grid">
                    <div><dt>Статус</dt><dd>{selected.status === "ok" ? "ОК" : selected.status === "error" ? "Ошибка" : "Нужна проверка"}</dd></div>
                    <div><dt>Время</dt><dd>{formatTime(selected.createdAt)}</dd></div>
                    <div><dt>Длительность</dt><dd>{selected.durationMs} мс</dd></div>
                  </dl>
                  {selected.error ? <p className="error-text">{selected.error}</p> : null}
                </section>
                <section>
                  <h3>Сырые данные</h3>
                  <pre className="pre-box">{JSON.stringify({ input: selected.input, output: selected.output }, null, 2)}</pre>
                </section>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
