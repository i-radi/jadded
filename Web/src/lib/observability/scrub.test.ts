// @vitest-environment node
import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors/app-error";
import { buildSentryOptions } from "@/lib/observability/options";
import {
  scrubBreadcrumb,
  scrubEvent,
  scrubText,
} from "@/lib/observability/scrub";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl";

describe("scrubText", () => {
  it.each([
    "01012345678",
    "0101 234 5678",
    "+201112345678",
    "00201212345678",
    "201512345678",
    "٠١٠١٢٣٤٥٦٧٨",
    "+٢٠١١١٢٣٤٥٦٧٨",
    "۰۱۰۱۲۳۴۵۶۷۸",
  ])("removes the phone number %s", (phone) => {
    expect(scrubText(`call ${phone} now`)).toBe("call [phone] now");
  });

  it("leaves ids and other numbers alone", () => {
    const text = "listing a01012345678f price 25000 order 123456789012345";
    expect(scrubText(text)).toBe(text);
  });

  it("removes emails, including encoded ones", () => {
    expect(scrubText("user a.b+c@mail.example.com failed")).toBe(
      "user [email] failed"
    );
    expect(scrubText("who=someone%40example.com")).toBe("who=[email]");
  });

  it("removes JWTs, bearer values and token, code and password pairs", () => {
    expect(scrubText(`jwt ${JWT}`)).toBe("jwt [jwt]");
    expect(scrubText("Bearer abc.def-123")).toBe("Bearer [redacted]");
    expect(scrubText("refreshToken=abc&code=123456 password=p@ss")).toBe(
      "refreshToken=[redacted]&code=[redacted] password=[redacted]"
    );
    expect(scrubText('{"accessToken":"abc"}')).toBe(
      '{"accessToken":"[redacted]"}'
    );
  });

  it("removes database key details and query strings", () => {
    expect(
      scrubText("duplicate Key (lower(email))=(x (y)) already exists.")
    ).toContain("=([redacted]) already exists.");
    expect(scrubText("GET https://x.test/a?q=secret#h failed")).toBe(
      "GET https://x.test/a failed"
    );
    expect(scrubText("at /listings?phone=1")).toBe("at /listings");
  });
});

describe("scrubEvent", () => {
  const event = (): ErrorEvent => ({
    type: undefined,
    message: "failed for a@b.co",
    server_name: "host-1",
    user: { id: "u1", email: "a@b.co", ip_address: "1.2.3.4" },
    request: {
      url: "https://jadded.eg/x?token=1",
      method: "POST",
      data: { phone: "01012345678" },
      cookies: { rb_access: JWT },
      query_string: "token=1",
      headers: {
        Authorization: `Bearer ${JWT}`,
        Cookie: "a=b",
        "X-Jobs-Secret": "s",
        "X-Client-IP": "1.2.3.4",
        "X-Client-IP-Secret": "s",
        "X-Hub-Signature-256": "s",
        "x-forwarded-for": "1.2.3.4",
        referer: "https://jadded.eg/y?code=2",
      },
    },
    exception: {
      values: [
        {
          type: "Error",
          value: "bad 01012345678",
          stacktrace: { frames: [{ filename: "a.js", vars: { p: "x" } }] },
        },
      ],
    },
    contexts: { nextjs: { request_path: "/a?password=1" } },
    extra: { body: "raw", sessionToken: "abc", note: "a@b.co" },
    breadcrumbs: [{ message: "to a@b.co" }],
  });

  it("drops bodies, cookies, query strings, headers and user details", () => {
    const result = scrubEvent(event())!;

    expect(result.user).toEqual({ id: "u1" });
    expect(result.server_name).toBeUndefined();
    expect(result.request).toEqual({
      url: "https://jadded.eg/x",
      method: "POST",
      headers: { referer: "https://jadded.eg/y" },
    });
    expect(result.message).toBe("failed for [email]");
    expect(result.exception?.values?.[0]?.value).toBe("bad [phone]");
    expect(result.exception?.values?.[0]?.stacktrace?.frames).toEqual([
      { filename: "a.js" },
    ]);
    expect(result.contexts).toEqual({ nextjs: { request_path: "/a" } });
    expect(result.extra).toEqual({
      sessionToken: "[redacted]",
      note: "[email]",
    });
    expect(result.breadcrumbs).toEqual([{ message: "to [email]" }]);
    expect(JSON.stringify(result)).not.toMatch(/01012345678|a@b\.co|eyJ/);
  });

  it.each([
    new AppError({ code: "NETWORK_ERROR", message: "offline" }),
    new AppError({ code: "VALIDATION_ERROR", message: "bad", status: 400 }),
    new AppError({ code: "UNKNOWN_ERROR", message: "slow down", status: 429 }),
  ])("does not report the expected error $message", (originalException) => {
    expect(scrubEvent(event(), { originalException })).toBeNull();
  });

  it("survives circular data", () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(() => scrubBreadcrumb({ data: loop })).not.toThrow();
  });

  it("cleans breadcrumb data", () => {
    expect(
      scrubBreadcrumb({
        category: "fetch",
        data: { url: "/api/proxy/x?q=1", headers: { a: "b" }, status_code: 500 },
      }).data
    ).toEqual({ url: "/api/proxy/x", status_code: 500 });
  });
});

describe("buildSentryOptions", () => {
  it("reports errors only, with the scrubbers attached", () => {
    const options = buildSentryOptions({
      dsn: "https://k@o1.ingest.sentry.io/2",
      environment: "production",
      release: "abc123",
    });

    expect(options.beforeSend).toBe(scrubEvent);
    expect(options.beforeBreadcrumb).toBe(scrubBreadcrumb);
    expect(options).not.toHaveProperty("tracesSampleRate");
    expect(options).not.toHaveProperty("integrations");
    expect(options.release).toBe("abc123");
  });
});
