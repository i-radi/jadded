function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** ISO timestamp -> value for `<input type="datetime-local">` (local time). */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** `<input type="datetime-local">` value -> ISO timestamp (`null` when empty/invalid). */
export function localInputToIso(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const time = new Date(trimmed).getTime();
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}
