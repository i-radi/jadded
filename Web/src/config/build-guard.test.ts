import { describe, expect, it } from "vitest";
import { assertBuildConfig } from "./build-guard";

describe("assertBuildConfig", () => {
  it("rejects demo mode in production", () => {
    expect(() =>
      assertBuildConfig({
        NEXT_PUBLIC_APP_ENV: "production",
        NEXT_PUBLIC_DEMO_MODE: "true",
      })
    ).toThrow(/Demo mode is not allowed in production/);
  });

  it.each([
    ["production", "false"],
    ["production", undefined],
    ["staging", "true"],
    ["qa", "true"],
    [undefined, "true"],
  ])("allows APP_ENV=%s with DEMO_MODE=%s", (appEnv, demo) => {
    expect(() =>
      assertBuildConfig({
        NEXT_PUBLIC_APP_ENV: appEnv,
        NEXT_PUBLIC_DEMO_MODE: demo,
      })
    ).not.toThrow();
  });
});
