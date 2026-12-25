// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  captureRequestError: vi.fn(),
}));
const env = vi.hoisted(() => ({
  NEXT_PUBLIC_APP_ENV: "production",
  NEXT_PUBLIC_SENTRY_DSN: undefined as string | undefined,
  SENTRY_DSN: undefined as string | undefined,
}));

vi.mock("@sentry/nextjs", () => sentry);
vi.mock("@/config/env", () => ({ env }));

const REQUEST_ERROR = [
  new Error("x"),
  { path: "/", method: "GET", headers: {} },
  { routerKind: "App Router", routePath: "/", routeType: "render", revalidateReason: undefined },
] as const;

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

afterEach(() => {
  env.NEXT_PUBLIC_SENTRY_DSN = undefined;
  env.SENTRY_DSN = undefined;
});

describe("without a DSN", () => {
  it("does nothing in the browser or on the server", async () => {
    const client = await import("@/lib/observability/client");
    const server = await import("@/lib/observability/server");

    await expect(client.startErrorReporting()).resolves.toBeNull();
    await server.startServerErrorReporting();
    await server.reportRequestError(...REQUEST_ERROR);

    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.captureRequestError).not.toHaveBeenCalled();
  });
});

describe("with a DSN", () => {
  it("starts the browser SDK once and reports errors", async () => {
    env.NEXT_PUBLIC_SENTRY_DSN = "https://k@o1.ingest.sentry.io/2";
    const client = await import("@/lib/observability/client");

    await client.startErrorReporting();
    client.reportError(new Error("boom"));

    await vi.waitFor(() =>
      expect(sentry.captureException).toHaveBeenCalledTimes(1)
    );
    expect(sentry.init).toHaveBeenCalledTimes(1);
  });

  it("uses the server DSN on the server and reports request errors", async () => {
    env.SENTRY_DSN = "https://s@o1.ingest.sentry.io/3";
    const server = await import("@/lib/observability/server");

    await server.startServerErrorReporting();
    await server.reportRequestError(...REQUEST_ERROR);

    expect(sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({ dsn: env.SENTRY_DSN })
    );
    expect(sentry.captureRequestError).toHaveBeenCalledWith(...REQUEST_ERROR);
  });

  it("does not fail when the SDK cannot start", async () => {
    env.SENTRY_DSN = "not-a-dsn";
    sentry.init.mockImplementationOnce(() => {
      throw new Error("bad");
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const server = await import("@/lib/observability/server");

    await expect(server.startServerErrorReporting()).resolves.toBeUndefined();
    warn.mockRestore();
  });
});
