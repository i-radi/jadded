/**
 * Up to two initials from a display name (first letter of the first and last
 * word). Works for Arabic and Latin names; returns "" for an empty name.
 */
export function getNameInitials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) return "";
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const letters = [first, last]
    .filter((word): word is string => Boolean(word))
    .map((word) => Array.from(word)[0] ?? "");
  return letters.join("").toLocaleUpperCase();
}
