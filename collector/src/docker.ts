import { request } from "node:http";

const socketPath = process.env.DOCKER_SOCKET ?? "/var/run/docker.sock";

function dockerRequest(path: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, path, method: "GET" }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8").replace(/[\u0000-\u001f]+/g, "");
        try {
          resolve(body ? JSON.parse(body) : null);
        } catch {
          resolve(body);
        }
      });
    });
    req.on("error", reject);
    req.end();
  });
}

export async function listContainers() {
  return (await dockerRequest("/containers/json?all=1")) as Array<Record<string, unknown>>;
}

export async function inspectContainer(id: string) {
  return (await dockerRequest(`/containers/${id}/json`)) as Record<string, unknown>;
}

export async function getContainerLogs(id: string, tail: number) {
  const safeTail = Math.min(Math.max(tail, 0), 300);
  const result = await dockerRequest(`/containers/${id}/logs?stdout=1&stderr=1&tail=${safeTail}`);
  return typeof result === "string" ? result : JSON.stringify(result ?? "");
}
