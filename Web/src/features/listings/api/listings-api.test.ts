import { describe, expect, it } from "vitest";
import { resolveListingMediaUrl } from "@/features/listings/api/listings-api";

describe("resolveListingMediaUrl", () => {
  it("rewrites relative /api/ media URLs to /api/proxy/ and leaves external/blob URLs untouched", () => {
    expect(resolveListingMediaUrl("/api/listings/media/abc.jpg")).toBe(
      "/api/proxy/listings/media/abc.jpg"
    );
    expect(resolveListingMediaUrl("/api/proxy/listings/media/abc.jpg")).toBe(
      "/api/proxy/listings/media/abc.jpg"
    );
    expect(resolveListingMediaUrl("https://cdn.jadded.eg/abc.jpg")).toBe(
      "https://cdn.jadded.eg/abc.jpg"
    );
    expect(resolveListingMediaUrl("blob:http://localhost:3000/123")).toBe(
      "blob:http://localhost:3000/123"
    );
  });
});
