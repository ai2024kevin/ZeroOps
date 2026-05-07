export type ServiceCandidate = {
  name: string;
  source?: "docker" | "host";
  externalId?: string;
  composeProject?: string;
  composeService?: string;
  image?: string;
  ports: string[];
  labels: Record<string, string>;
  status: string;
  health?: string;
  logsTail?: string;
  restartCount?: number;
};

export type HostServiceUnit = {
  name: string;
  loadState?: string;
  activeState?: string;
  subState?: string;
  description?: string;
  logsTail?: string;
};

function stringLabels(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  const result: Record<string, string> = {};
  for (const [key, labelValue] of Object.entries(value as Record<string, unknown>)) result[key] = String(labelValue);
  return result;
}

export function normalizeContainer(container: Record<string, unknown>, inspect: Record<string, unknown>, logsTail?: string): ServiceCandidate {
  const config = inspect.Config as Record<string, unknown> | undefined;
  const labels = stringLabels(container.Labels ?? config?.Labels);
  const names = Array.isArray(container.Names) ? container.Names.map(String) : [];
  const name = labels["com.docker.compose.project"] && labels["com.docker.compose.service"]
    ? `${labels["com.docker.compose.project"]}:${labels["com.docker.compose.service"]}`
    : (names[0] ?? String(container.Id ?? "unknown")).replace(/^\//, "");
  const state = inspect.State as Record<string, unknown> | undefined;
  const networkSettings = inspect.NetworkSettings as Record<string, unknown> | undefined;
  const portsObject = networkSettings?.Ports as Record<string, unknown> | undefined;
  const ports = portsObject ? Object.keys(portsObject) : [];
  return {
    name,
    source: "docker",
    externalId: String(container.Id ?? inspect.Id ?? ""),
    composeProject: labels["com.docker.compose.project"],
    composeService: labels["com.docker.compose.service"],
    image: String(container.Image ?? inspect.Image ?? ""),
    ports,
    labels,
    status: String(state?.Status ?? container.State ?? "unknown"),
    health: typeof state?.Health === "object" ? String((state.Health as Record<string, unknown>).Status ?? "unknown") : undefined,
    logsTail,
    restartCount: typeof state?.RestartCount === "number" ? state.RestartCount : undefined,
  };
}

export function normalizeHostService(unit: HostServiceUnit): ServiceCandidate {
  const status = unit.activeState ?? "unknown";
  const health = status === "active" ? "healthy" : status === "failed" ? "unhealthy" : status === "activating" ? "warning" : undefined;
  return {
    name: `host:${unit.name}`,
    source: "host",
    externalId: unit.name,
    image: unit.description,
    ports: [],
    labels: {
      source: "systemd",
      loadState: unit.loadState ?? "unknown",
      activeState: unit.activeState ?? "unknown",
      subState: unit.subState ?? "unknown",
    },
    status,
    health,
    logsTail: unit.logsTail,
  };
}
