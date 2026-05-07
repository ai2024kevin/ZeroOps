import { describe, expect, it } from "vitest";
import { normalizeContainer } from "./normalize";

describe("normalizeContainer", () => {
  it("строит имя сервиса из Docker Compose labels", () => {
    const result = normalizeContainer(
      {
        Id: "container-1",
        Image: "api:latest",
        Labels: {
          "com.docker.compose.project": "zero",
          "com.docker.compose.service": "api",
        },
      },
      {
        State: { Status: "running", Health: { Status: "healthy" }, RestartCount: 2 },
        NetworkSettings: { Ports: { "3000/tcp": [{ HostPort: "3000" }] } },
      },
      "последние строки логов",
    );

    expect(result).toMatchObject({
      name: "zero:api",
      externalId: "container-1",
      composeProject: "zero",
      composeService: "api",
      image: "api:latest",
      status: "running",
      health: "healthy",
      restartCount: 2,
      logsTail: "последние строки логов",
    });
    expect(result.ports).toEqual(["3000/tcp"]);
  });

  it("использует Docker name, если compose labels отсутствуют", () => {
    const result = normalizeContainer(
      { Id: "container-2", Names: ["/standalone-api"], Image: "standalone:1" },
      { State: { Status: "exited" }, NetworkSettings: { Ports: {} } },
    );

    expect(result.name).toBe("standalone-api");
    expect(result.composeProject).toBeUndefined();
    expect(result.status).toBe("exited");
  });

  it("приводит label values к строкам", () => {
    const result = normalizeContainer(
      { Id: "container-3", Labels: { numeric: 42, boolean: true } },
      { State: { Status: "running" } },
    );

    expect(result.labels).toEqual({ numeric: "42", boolean: "true" });
  });
});
