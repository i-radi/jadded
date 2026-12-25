// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.spyOn(console, "warn").mockImplementation(() => {});

import { config, proxy } from "@/proxy";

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

describe("proxy: language (R53)", () => {
  function send(path: string, cookie?: string, headers: HeadersInit = {}) {
    return proxy(
      new NextRequest(`http://localhost:3000${path}`, {
        headers: { ...headers, ...(cookie ? { cookie } : {}) },
      })
    );
  }
  const rewrite = (response: Response) =>
    response.headers.get("x-middleware-rewrite");

  it.each([
    ["/", undefined, "http://localhost:3000/ar"],
    ["/terms", "jadded_lang=en", "http://localhost:3000/en/terms"],
    ["/terms", "jadded_lang=fr", "http://localhost:3000/ar/terms"],
    ["/listings/abc", "jadded_lang=en", "http://localhost:3000/en/listings/abc"],
    ["/?lang=en", "jadded_lang=ar", "http://localhost:3000/en?lang=en"],
    ["/about?lang=xx", "jadded_lang=en", "http://localhost:3000/en/about?lang=xx"],
    ["/arabic", undefined, "http://localhost:3000/ar/arabic"],
  ])("rewrites %s with cookie %s", (path, cookie, target) => {
    const response = send(path, cookie);

    expect(rewrite(response)).toBe(target);
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "default-src 'self'"
    );
  });

  it("ignores the browser language", () => {
    const response = send("/", undefined, { "accept-language": "en-US" });
    expect(rewrite(response)).toBe("http://localhost:3000/ar");
  });

  it("stores ?lang= in the cookie, and nothing otherwise", () => {
    expect(send("/?lang=en").headers.get("set-cookie")).toMatch(
      /jadded_lang=en; Path=\/;.*Max-Age=31536000.*SameSite=lax/i
    );
    expect(send("/", "jadded_lang=en").headers.get("set-cookie")).toBeNull();
  });

  it("keeps the language choice on a guard redirect", () => {
    const response = send("/account?lang=en");

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login?redirect=%2Faccount%3Flang%3Den"
    );
    expect(response.headers.get("set-cookie")).toContain("jadded_lang=en");
  });

  it.each([
    ["/ar", "/?lang=ar"],
    ["/en/terms", "/terms?lang=en"],
    ["/en/listings/abc?x=1", "/listings/abc?x=1&lang=en"],
    ["/ar/account", "/account?lang=ar"],
    ["/en//evil.example", "//evil.example?lang=en"],
  ])("redirects the internal path %s permanently", (path, target) => {
    const response = send(path);

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      `http://localhost:3000${target}`
    );
  });

  it.each([
    ["/", true],
    ["/listings/abc", true],
    ["/apiary", true],
    ["/api/proxy/x", false],
    ["/_next/static/a.js", false],
    ["/.well-known/assetlinks.json", false],
    ["/icon.svg", false],
    ["/sitemap.xml", false],
  ])("matcher covers %s: %s", (path, covered) => {
    const pattern = new RegExp(`^${config.matcher[0]}$`);
    expect(pattern.test(path)).toBe(covered);
  });
});
