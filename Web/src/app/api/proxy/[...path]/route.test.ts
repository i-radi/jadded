// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

vi.mock("@/config/env", () => ({
  env: {
    API_BASE_URL: "http://api.test/api",
    API_TIMEOUT_MS: 5000,
    AUTH_REFRESH_PATH: "/auth/refresh",
  },
}));

vi.mock("@/lib/auth/session", () => ({
  getAccessToken: vi.fn(async () => "access-token"),
  getRefreshToken: vi.fn(async () => undefined),
  setAuthCookies: vi.fn(),
  clearAuthCookies: vi.fn(),
}));

import { GET, POST } from "@/app/api/proxy/[...path]/route";

const fetchMock = vi.fn();

function context(path: string[]) {
  return { params: Promise.resolve({ path }) };
}

describe("BFF proxy — user avatars", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("forwards the multipart avatar upload with its boundary and the bearer token", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { id: "u-1" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    const formData = new FormData();
    formData.append(
      "file",
      new File([new Uint8Array([1, 2, 3])], "me.png", { type: "image/png" })
    );
    const request = new NextRequest("http://localhost/api/proxy/auth/me/avatar", {
      method: "POST",
      body: formData,
    });
    const sentContentType = request.headers.get("content-type");

    const response = await POST(request, context(["auth", "me", "avatar"]));

    expect(response.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/auth/me/avatar");
    expect(init.method).toBe("POST");
    const headers = init.headers as Headers;
    expect(sentContentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(headers.get("Content-Type")).toBe(sentContentType);
    expect(headers.get("Authorization")).toBe("Bearer access-token");
    const forwarded = new TextDecoder().decode(init.body as ArrayBuffer);
    expect(forwarded).toContain('name="file"; filename="me.png"');
  });

  it("serves /auth/avatars/... images with their content type and cache header", async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    fetchMock.mockResolvedValue(
      new Response(bytes, {
        status: 200,
        headers: {
          "content-type": "image/png",
          "cache-control": "public, max-age=86400",
        },
      })
    );
    const request = new NextRequest(
      "http://localhost/api/proxy/auth/avatars/abc123/pic.png"
    );

    const response = await GET(request, context(["auth", "avatars", "abc123", "pic.png"]));

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://api.test/api/auth/avatars/abc123/pic.png"
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });
});

describe("BFF proxy — language", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["jadded_lang=en", "en"],
    ["", "ar"],
  ])("sends the site language, not the browser's (%s)", async (cookie, lang) => {
    const request = new NextRequest("http://localhost/api/proxy/listings", {
      headers: { "Accept-Language": "fr-FR", ...(cookie ? { cookie } : {}) },
    });

    await GET(request, context(["listings"]));

    const init = fetchMock.mock.calls[0]?.[1] as { headers: Headers };
    expect(init.headers.get("Accept-Language")).toBe(lang);
  });
});

describe("BFF proxy — CSV exports (STORY-057)", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("forwards the file name and leaves the bytes, BOM included, untouched", async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, 0x22, 0x61, 0x22, 0x0d, 0x0a]);
    const disposition = 'attachment; filename="jadded-users-20261225-1200.csv"';
    fetchMock.mockResolvedValue(
      new Response(bytes, {
        status: 200,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": disposition,
          "cache-control": "private, no-store",
        },
      })
    );

    const response = await GET(
      new NextRequest("http://localhost/api/proxy/admin/users/export?search=a"),
      context(["admin", "users", "export"])
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://api.test/api/admin/users/export?search=a"
    );
    expect(response.headers.get("content-disposition")).toBe(disposition);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });
});

describe("BFF proxy — listing video (STORY-038)", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("gives only the video upload 180 seconds", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    for (const path of ["listings/media/video", "listings/media"]) {
      await POST(
        new NextRequest(`http://localhost/api/proxy/${path}`, {
          method: "POST",
          body: "x",
        }),
        context(path.split("/"))
      );
    }
    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([180_000, 5000]);
  });
});
