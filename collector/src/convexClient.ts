import type { ServiceCandidate } from "./normalize.js";

export async function sendSnapshot(services: ServiceCandidate[]) {
  const targetUrl = process.env.COLLECTOR_TARGET_URL;
  const apiKey = process.env.COLLECTOR_API_KEY;
  if (!targetUrl) throw new Error("COLLECTOR_TARGET_URL is required");
  if (!apiKey) throw new Error("COLLECTOR_API_KEY is required");
  const response = await fetch(targetUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Collector-Key": apiKey },
    body: JSON.stringify({ collectorVersion: "0.1.0", services }),
  });
  if (!response.ok) throw new Error(`Collector ingest failed: ${response.status} ${await response.text()}`);
  return await response.json();
}
