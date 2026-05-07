import { getContainerLogs, inspectContainer, listContainers } from "./docker.js";
import { sendSnapshot } from "./convexClient.js";
import { normalizeContainer, normalizeHostService } from "./normalize.js";
import { listHostServices } from "./systemd.js";

async function collectOnce() {
  const includeLogs = process.env.COLLECTOR_INCLUDE_LOGS !== "false";
  const logTail = Number(process.env.COLLECTOR_LOG_TAIL ?? "80");
  const containers = await listContainers();
  const services = [];
  for (const container of containers) {
    const id = String(container.Id);
    const inspect = await inspectContainer(id);
    const logsTail = includeLogs ? await getContainerLogs(id, logTail).catch((error) => `LOG_READ_FAILED: ${String(error)}`) : undefined;
    services.push(normalizeContainer(container, inspect, logsTail));
  }
  const hostUnits = await listHostServices(includeLogs, logTail).catch((error) => {
    console.error(JSON.stringify({ event: "systemd-collector-degraded", error: String(error) }));
    return [];
  });
  for (const unit of hostUnits) services.push(normalizeHostService(unit));
  const result = await sendSnapshot(services);
  console.log(JSON.stringify({ event: "snapshot-sent", result }));
}

async function main() {
  const intervalSeconds = Number(process.env.COLLECTOR_INTERVAL_SECONDS ?? "0");
  await collectOnce();
  if (intervalSeconds > 0) {
    setInterval(() => {
      collectOnce().catch((error) => console.error(JSON.stringify({ event: "collector-error", error: String(error) })));
    }, intervalSeconds * 1000);
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "collector-fatal", error: String(error) }));
  process.exit(1);
});
