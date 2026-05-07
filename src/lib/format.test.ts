import { describe, expect, it } from "vitest";
import { formatTime, shortText } from "./format";

describe("formatTime", () => {
  it("возвращает дефис для пустого значения", () => {
    expect(formatTime(null)).toBe("-");
  });

  it("форматирует корректную дату", () => {
    expect(formatTime("2026-05-03T10:00:00.000Z")).not.toBe("-");
  });
});

describe("shortText", () => {
  it("обрезает длинный текст", () => {
    expect(shortText("1234567890", 5)).toBe("1234…");
  });

  it("оставляет короткий текст без изменений", () => {
    expect(shortText("норма", 10)).toBe("норма");
  });
});
