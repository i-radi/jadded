// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = __dirname;

const sources = readdirSync(root, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /\.(ts|tsx)$/.test(file))
  .filter((file) => !/\.test\.(ts|tsx)$/.test(file));

/** Comments may quote Arabic; only code is checked. */
const code = (file: string) =>
  readFileSync(path.join(root, file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");

const MAY_HOLD_ARABIC = [
  /^lib\/i18n\//,
  /^content\//,
  /^lib\/demo\//,
  /-demo\.ts$/,
  // These API modules carry their demo-mode fixtures inline.
  /^features\/[^/]+\/api\/[^/]+-api\.ts$/,
  // Character classes that redact Arabic-digit phone numbers.
  /^lib\/observability\/scrub\.ts$/,
];

describe("source guards", () => {
  it("keeps visible Arabic text in the dictionaries and content", () => {
    const offenders = sources.filter(
      (file) =>
        !MAY_HOLD_ARABIC.some((allowed) => allowed.test(file)) &&
        /[\u0600-\u06FF]/.test(code(file))
    );
    expect(offenders).toEqual([]);
  });

  it("formats dates and numbers only in lib/i18n/format.ts", () => {
    const offenders = sources.filter(
      (file) =>
        file !== "lib/i18n/format.ts" &&
        /toLocale(Date|Time)?String|\bIntl\./.test(code(file))
    );
    expect(offenders).toEqual([]);
  });
});
