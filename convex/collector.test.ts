import { describe, expect, it } from "vitest";
import { identityKey, severityFor } from "./collector";

describe("identityKey", () => {
  it("использует compose project/service как стабильный ключ", () => {
    expect(identityKey({ composeProject: "zero", composeService: "api", name: "random-container" })).toBe("zero:api");
  });

  it("использует имя контейнера без compose labels", () => {
    expect(identityKey({ name: "standalone-api" })).toBe("standalone-api");
  });
});

describe("severityFor", () => {
  it("помечает остановленный контейнер как error", () => {
    expect(severityFor({ status: "exited" })).toBe("error");
    expect(severityFor({ status: "dead" })).toBe("error");
  });

  it("помечает restarting как warning", () => {
    expect(severityFor({ status: "restarting" })).toBe("warning");
  });

  it("помечает unhealthy healthcheck как error", () => {
    expect(severityFor({ status: "running", health: "unhealthy" })).toBe("error");
  });

  it("помечает подозрительные логи как warning", () => {
    expect(severityFor({ status: "running", logsTail: "request timeout in worker" })).toBe("warning");
  });

  it("оставляет нормальный контейнер в info", () => {
    expect(severityFor({ status: "running", health: "healthy", logsTail: "started" })).toBe("info");
  });
});
