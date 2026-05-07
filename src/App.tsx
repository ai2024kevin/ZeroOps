import { useConvexAuth } from "convex/react";
import { useState } from "react";
import { AuditPage } from "./features/audit/AuditPage";
import { SignIn } from "./features/auth/SignIn";
import { EventsPage } from "./features/events/EventsPage";
import { IncidentsPage } from "./features/incidents/IncidentsPage";
import { ServicesPage } from "./features/services/ServicesPage";

type Tab = "events" | "incidents" | "services" | "audit";

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "events", label: "События" },
  { id: "incidents", label: "Инциденты" },
  { id: "services", label: "Сервисы" },
  { id: "audit", label: "Аудит" },
];

export default function App() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [tab, setTab] = useState<Tab>("events");
  const [operatorSession, setOperatorSession] = useState(false);

  if (isLoading) {
    return <main className="app-shell loading-shell">Загрузка ZeroOps...</main>;
  }

  if (!isAuthenticated && !operatorSession) {
    return (
      <main className="app-shell auth-shell">
        <SignIn onSignedIn={() => setOperatorSession(true)} />
      </main>
    );
  }

  return <AppShell tab={tab} onTabChange={setTab} />;
}

export function BypassApp() {
  const [tab, setTab] = useState<Tab>("events");
  return <AppShell tab={tab} onTabChange={setTab} />;
}

function AppShell({ tab, onTabChange }: { tab: Tab; onTabChange: (t: Tab) => void }) {
  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Основная навигация">
        <div className="brand-mark" aria-label="ZeroOps">
          <span>ZeroOps</span>
        </div>
        {tabs.map((item) => (
          <button
            key={item.id}
            className={tab === item.id ? "nav-item active" : "nav-item"}
            onClick={() => onTabChange(item.id)}
            type="button"
            aria-current={tab === item.id ? "page" : undefined}
          >
            {item.label}
          </button>
        ))}
        <footer className="app-footer">
          <span>ZeroOps v0.1</span>
          <span>Convex · OpenAI · Docker</span>
        </footer>
      </aside>
      <section className="content-shell">
        {tab === "events" && <EventsPage />}
        {tab === "incidents" && <IncidentsPage />}
        {tab === "services" && <ServicesPage />}
        {tab === "audit" && <AuditPage />}
      </section>
    </main>
  );
}
