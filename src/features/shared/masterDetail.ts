export type SelectableRow = { id: string };

export function chooseSelectedId<T extends SelectableRow>(
  rows: T[],
  currentId: string | null | undefined,
) {
  if (rows.length === 0) return null;
  if (currentId != null && rows.some((row) => row.id === currentId)) return currentId;
  return rows[0].id;
}
