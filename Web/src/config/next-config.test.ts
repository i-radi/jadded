// @vitest-environment node
import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { afterEach, describe, expect, it, vi } from "vitest";

const withSentryConfig = vi.hoisted(() =>
  vi.fn((config: object) => ({ ...config, wrapped: true }))
);
vi.mock("@sentry/nextjs/config", () => ({ withSentryConfig }));

import config from "../../next.config";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("next.config and Sentry", () => {
  it("is unchanged without an auth token", () => {
    vi.stubEnv("SENTRY_AUTH_TOKEN", "");

    expect(config(PHASE_PRODUCTION_SERVER)).not.toHaveProperty("wrapped");
    expect(withSentryConfig).not.toHaveBeenCalled();
  });

  it("uploads and then deletes source maps with a token", () => {
    vi.stubEnv("SENTRY_AUTH_TOKEN", "test-token");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_RELEASE", "abc123");

    expect(config(PHASE_PRODUCTION_SERVER)).toHaveProperty("wrapped", true);
    expect(withSentryConfig).toHaveBeenCalledWith(
      expect.objectContaining({ output: "standalone" }),
      expect.objectContaining({
        authToken: "test-token",
        release: { name: "abc123" },
        sourcemaps: { delete: true },
      })
    );
  });
});
