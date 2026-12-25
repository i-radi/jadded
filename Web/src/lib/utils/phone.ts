/** Egyptian mobile in one shape, to tell whether the number really changed. */
export function normalizeEgyptianMobile(value: string): string {
  const compact = value.replace(/[\s-]/g, "");
  if (compact.startsWith("0")) return `+20${compact.slice(1)}`;
  if (compact.startsWith("1")) return `+20${compact}`;
  return compact;
}
