// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.spyOn(console, "warn").mockImplementation(() => {});

import { proxy } from "@/proxy";

function run(path: string, signedIn: boolean) {
  const request = new NextRequest(`http://localhost:3000${path}`, {
    headers: signedIn ? { cookie: "app_access_token=jwt" } : {},
  });
  return proxy(request);
}

const location = (path: string, signedIn: boolean) =>
  run(path, signedIn).headers.get("location");

describe("proxy: password pages", () => {
  it.each(["/forgot-password", "/reset-password"])(
    "treats %s like /login",
    (path) => {
      expect(location(path, false)).toBeNull();
      expect(location(path, true)).toBe("http://localhost:3000/");
      expect(location(`${path}?intent=set-password`, true)).toBeNull();
    }
  );
});

describe("proxy: Content-Security-Policy", () => {
  it.each([
    ["a public page", "/", false],
    ["the sign-in redirect", "/account", false],
    ["the admin redirect", "/admin", true],
    ["the signed-in redirect", "/login", true],
  ])("is set on %s", (_name, path, signedIn) => {
    const csp = run(path, signedIn).headers.get("Content-Security-Policy");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("keeps the redirects", () => {
    expect(location("/account?tab=1", false)).toBe(
      "http://localhost:3000/login?redirect=%2Faccount%3Ftab%3D1"
    );
    expect(location("/admin", true)).toBe("http://localhost:3000/");
  });
});
