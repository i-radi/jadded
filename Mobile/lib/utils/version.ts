const VERSION = /^\d{1,3}(\.\d{1,3}){0,2}$/

/** Segment-by-segment numeric comparison. Anything unreadable is "not lower", so the gate fails open. */
export function isVersionLower(current: string | null | undefined, minimum: string | null | undefined): boolean {
  if (!current || !minimum || !VERSION.test(current) || !VERSION.test(minimum)) return false
  const a = current.split('.').map(Number)
  const b = minimum.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0)
    if (difference !== 0) return difference < 0
  }
  return false
}
