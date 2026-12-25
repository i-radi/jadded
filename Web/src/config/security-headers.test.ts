import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  parseMediaOrigins,
  STATIC_SECURITY_HEADERS,
} from "@/config/security-headers";

function directive(csp: string, name: string): string[] {
  const found = csp.split("; ").find((part) => part.split(" ")[0] === name);
  return found ? found.split(" ").slice(1) : [];
}

describe("buildContentSecurityPolicy", () => {
  it("allows any https image when no media host is configured", () => {
    const csp = buildContentSecurityPolicy({});
    expect(directive(csp, "img-src")).toContain("https:");
    expect(directive(csp, "script-src")).not.toContain("'unsafe-eval'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
  });

  it("limits images to the configured media origins", () => {
    const img = directive(
      buildContentSecurityPolicy({
        mediaOrigins:
          "https://media.jadded.eg/photos, cdn.example.com https://media.jadded.eg",
      }),
      "img-src"
    );
    expect(img).not.toContain("https:");
    expect(img).toContain("https://media.jadded.eg");
    expect(img).toContain("https://cdn.example.com");
    expect(new Set(img).size).toBe(img.length);
  });

  it("adds the API and Sentry origins to connect-src, without the DSN key", () => {
    const connect = directive(
      buildContentSecurityPolicy({
        apiBaseUrl: "https://api.jadded.eg/api",
        sentryDsns: [undefined, "https://abc123@o1.ingest.sentry.io/42"],
      }),
      "connect-src"
    );
    expect(connect).toContain("https://api.jadded.eg");
    expect(connect).toContain("https://o1.ingest.sentry.io");
    expect(connect.join(" ")).not.toContain("abc123");
  });

  it("relaxes only what development needs", () => {
    const csp = buildContentSecurityPolicy({ isDevelopment: true });
    expect(directive(csp, "script-src")).toContain("'unsafe-eval'");
    expect(directive(csp, "connect-src")).toContain("ws:");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("ignores unusable media values", () => {
    expect(parseMediaOrigins("javascript:alert(1) ,, ")).toEqual([]);
  });

  it("denies framing and does not isolate the Google popup", () => {
    const names = STATIC_SECURITY_HEADERS.map((header) => header.key);
    expect(names).toContain("X-Frame-Options");
    expect(names).toContain("Strict-Transport-Security");
    expect(names).not.toContain("Cross-Origin-Opener-Policy");
  });
});

describe("media-src (STORY-038)", () => {
  it("allows any https video until the private host is configured", () => {
    expect(
      directive(buildContentSecurityPolicy({}), "media-src")
    ).toEqual(["'self'", "blob:", "https:"]);
  });

  it("limits video to the private storage host", () => {
    expect(
      directive(
        buildContentSecurityPolicy({
          privateMediaOrigins: "https://acc.r2.cloudflarestorage.com/",
          apiBaseUrl: "http://localhost:5000/api",
        }),
        "media-src"
      )
    ).toEqual(["'self'", "blob:", "https://acc.r2.cloudflarestorage.com"]);
  });
});
