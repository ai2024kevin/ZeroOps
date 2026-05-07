import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { HostServiceUnit } from "./normalize.js";

const execFileAsync = promisify(execFile);

async function commandExists(command: string) {
  try {
    await execFileAsync("sh", ["-c", `command -v ${command}`]);
    return true;
  } catch {
    return false;
  }
}

async function journalTail(unit: string, tail: number) {
  if (!(await commandExists("journalctl"))) return undefined;
  const safeTail = String(Math.min(Math.max(tail, 0), 300));
  const { stdout } = await execFileAsync("journalctl", ["-u", unit, "-n", safeTail, "--no-pager"], { timeout: 5000 });
  return stdout.trim() || undefined;
}

export async function listHostServices(includeLogs: boolean, logTail: number): Promise<HostServiceUnit[]> {
  if (!(await commandExists("systemctl"))) return [];

  const { stdout } = await execFileAsync("systemctl", ["list-units", "--type=service", "--all", "--no-legend", "--plain"], { timeout: 10000 });
  const units = stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 100)
    .map((line) => {
      const [name, loadState, activeState, subState, ...descriptionParts] = line.split(/\s+/);
      return { name, loadState, activeState, subState, description: descriptionParts.join(" ") } satisfies HostServiceUnit;
    });

  if (!includeLogs) return units;
  return Promise.all(units.map(async (unit) => ({ ...unit, logsTail: await journalTail(unit.name, logTail).catch(() => undefined) })));
}
