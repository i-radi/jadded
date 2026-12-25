/**
 * Removes Egyptian phone numbers from listing text used in meta tags, Open Graph
 * and JSON-LD (STORY-059). The page itself is unchanged.
 */

// Arabic-Indic and extended Arabic-Indic digits, mapped 1:1 so indexes hold.
const toAscii = (text: string) =>
  text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) =>
    String(digit.charCodeAt(0) & 0xf)
  );

const SEP = "[\\s\\-._()/\\u200E\\u200F]*";
const digits = (count: number) => `(?:${SEP}\\d){${count}}`;

const PHONE = new RegExp(
  "(?<!\\d)" +
    "(?:" +
    // Mobile: 01x..., or +20 / 0020 / 20 before 1x...
    `(?:(?:\\+|00)?${SEP}2${SEP}(?:0${SEP})?|0${SEP})1${SEP}[0125]${digits(8)}` +
    // Landlines: Cairo (02) and Alexandria (03)
    `|0${SEP}(?:2${digits(8)}|3${digits(7)})` +
    ")(?!\\d)",
  "g"
);

export function redactPhones(text: string): string {
  let result = "";
  let end = 0;
  for (const match of toAscii(text).matchAll(PHONE)) {
    result += text.slice(end, match.index);
    end = match.index + match[0].length;
  }
  return (result + text.slice(end)).replace(/[ \t]{2,}/g, " ").trim();
}
