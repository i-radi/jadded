// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = path.resolve(__dirname, "../..");
const source = readFileSync(path.join(__dirname, "env.ts"), "utf8");
const readVariables = [
  ...new Set(
    [...source.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((match) => match[1])
  ),
];
const examples = readdirSync(webRoot).filter((file) =>
  /^\.env(\.\w+)?\.example$/.test(file)
);

describe("env example files", () => {
  it.each(examples)("%s lists every variable env.ts reads", (file) => {
    const content = readFileSync(path.join(webRoot, file), "utf8");
    const missing = readVariables.filter(
      (name) => !new RegExp(`^(# )?${name}=`, "m").test(content)
    );
    expect(missing).toEqual([]);
  });
});
