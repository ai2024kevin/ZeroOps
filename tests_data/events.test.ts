import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

type TestEvent = {
  service: string;
  level: "info" | "warning" | "error";
  message: string;
  ts: string;
};

describe("tests_data/events.jsonl", () => {
  it("содержит 10 валидных событий для демонстрации", () => {
    const file = readFileSync(resolve(process.cwd(), "tests_data/events.jsonl"), "utf8");
    const events = file.trim().split("\n").map((line) => JSON.parse(line) as TestEvent);
    expect(events).toHaveLength(10);
    expect(events.every((event) => event.service && event.message && event.ts)).toBe(true);
    expect(events.some((event) => event.level === "error")).toBe(true);
    expect(events.some((event) => event.level === "warning")).toBe(true);
  });
});
