// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockEnv = vi.hoisted(() => ({
  BFF_CLIENT_IP_SECRET: undefined as string | undefined,
  CLIENT_IP_XFF_HOPS: 1,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/config/env", () => ({ env: mockEnv }));

import { clientIpHeaders } from "@/lib/api/client-ip";

const incoming = new Headers({
  "x-forwarded-for": "6.6.6.6, 41.33.1.2, 10.0.0.1",
  "x-client-ip": "1.2.3.4",
  "x-client-ip-secret": "guess",
});

describe("clientIpHeaders", () => {
  beforeEach(() => {
    mockEnv.BFF_CLIENT_IP_SECRET = "s".repeat(32);
    mockEnv.CLIENT_IP_XFF_HOPS = 1;
  });

  it("forwards the visitor's user agent, secret or not", () => {
    mockEnv.BFF_CLIENT_IP_SECRET = undefined;
    expect(
      clientIpHeaders(new Headers({ "user-agent": "Phone/1.0" }))
    ).toEqual({ "User-Agent": "Phone/1.0" });
  });

  it("sends no address without a secret", () => {
    mockEnv.BFF_CLIENT_IP_SECRET = undefined;
    expect(clientIpHeaders(incoming)).toEqual({ "User-Agent": "" });
  });

  it("counts from the right and ignores the caller's own headers", () => {
    expect(clientIpHeaders(incoming)).toEqual({
      "User-Agent": "",
      "X-Client-IP": "10.0.0.1",
      "X-Client-IP-Secret": "s".repeat(32),
    });
    mockEnv.CLIENT_IP_XFF_HOPS = 2;
    expect(clientIpHeaders(incoming)["X-Client-IP"]).toBe("41.33.1.2");
  });

  it("sends no address when x-forwarded-for is missing or too short", () => {
    expect(clientIpHeaders(new Headers({ "x-client-ip": "1.2.3.4" }))).toEqual(
      { "User-Agent": "" }
    );
    mockEnv.CLIENT_IP_XFF_HOPS = 4;
    expect(clientIpHeaders(incoming)).toEqual({ "User-Agent": "" });
  });
});
