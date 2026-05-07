export function formatTime(value?: number | string | null) {
  if (!value) return "-";
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString();
}

export function shortText(value: string, max = 96) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}
