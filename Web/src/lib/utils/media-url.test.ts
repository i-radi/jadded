import { describe, expect, it } from "vitest";
import {
  isHttpUrl,
  isSafeMediaUrl,
  resolveApiMediaUrl,
} from "@/lib/utils/media-url";

describe("resolveApiMediaUrl", () => {
  it("routes API-relative URLs through the BFF proxy and leaves others alone", () => {
    expect(resolveApiMediaUrl("/api/subscriptions/proofs/a.png")).toBe(
      "/api/proxy/subscriptions/proofs/a.png"
    );
    expect(resolveApiMediaUrl("/api/proxy/x.png")).toBe("/api/proxy/x.png");
    expect(resolveApiMediaUrl("https://cdn.jadded.eg/a.png")).toBe(
      "https://cdn.jadded.eg/a.png"
    );
    expect(resolveApiMediaUrl("blob:http://localhost/1")).toBe(
      "blob:http://localhost/1"
    );
  });
});

describe("isSafeMediaUrl", () => {
  it("accepts same-origin paths, http(s) and blob URLs", () => {
    expect(isSafeMediaUrl("/api/proxy/x.png")).toBe(true);
    expect(isSafeMediaUrl("https://cdn.jadded.eg/a.png")).toBe(true);
    expect(isSafeMediaUrl("http://localhost:5000/a.png")).toBe(true);
    expect(isSafeMediaUrl("blob:http://localhost/1")).toBe(true);
  });

  it("rejects script, data, protocol-relative and empty values", () => {
    expect(isSafeMediaUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeMediaUrl("data:text/html,<script>1</script>")).toBe(false);
    expect(isSafeMediaUrl("//evil.example/a.png")).toBe(false);
    expect(isSafeMediaUrl("")).toBe(false);
    expect(isSafeMediaUrl(null)).toBe(false);
  });
});

describe("isHttpUrl", () => {
  it("accepts only absolute http(s) URLs", () => {
    expect(isHttpUrl("https://accept.paymob.com/pay/123")).toBe(true);
    expect(isHttpUrl("http://localhost:5000/stub-checkout")).toBe(true);
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpUrl("/relative")).toBe(false);
    expect(isHttpUrl(undefined)).toBe(false);
  });
});
