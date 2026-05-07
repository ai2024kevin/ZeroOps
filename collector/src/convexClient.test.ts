import { afterEach, describe, expect, it, vi } from "vitest";
import { sendSnapshot } from "./convexClient";

describe("sendSnapshot", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("требует URL collector endpoint", async () => {
    vi.stubEnv("COLLECTOR_API_KEY", "secret");

    await expect(sendSnapshot([])).rejects.toThrow("COLLECTOR_TARGET_URL is required");
  });

  it("требует collector ключ", async () => {
    vi.stubEnv("COLLECTOR_TARGET_URL", "https://example.test/api/v1/collector/ingest");

    await expect(sendSnapshot([])).rejects.toThrow("COLLECTOR_API_KEY is required");
  });

  it("отправляет snapshot с ключом и версией collector", async () => {
    vi.stubEnv("COLLECTOR_TARGET_URL", "https://example.test/api/v1/collector/ingest");
    vi.stubEnv("COLLECTOR_API_KEY", "secret");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendSnapshot([
      {
        name: "zero:api",
        externalId: "container-1",
        ports: ["3000/tcp"],
        labels: {},
        status: "running",
      },
    ]);

    expect(result).toEqual({ status: "ok" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://example.test/api/v1/collector/ingest",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Collector-Key": "secret" },
      }),
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.collectorVersion).toBe("0.1.0");
    expect(body.services).toHaveLength(1);
  });

  it("возвращает понятную ошибку при отказе ingest endpoint", async () => {
    vi.stubEnv("COLLECTOR_TARGET_URL", "https://example.test/api/v1/collector/ingest");
    vi.stubEnv("COLLECTOR_API_KEY", "secret");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("bad key", { status: 401 })));

    await expect(sendSnapshot([])).rejects.toThrow("Collector ingest failed: 401 bad key");
  });
});
