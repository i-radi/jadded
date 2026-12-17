import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const mockCookieMap = new Map<string, string>();
const mockCookieStore = {
  get: vi.fn((name: string) => {
    const value = mockCookieMap.get(name);
    return value !== undefined ? { name, value } : undefined;
  }),
  set: vi.fn((name: string, value: string) => {
    mockCookieMap.set(name, value);
  }),
  delete: vi.fn((name: string) => {
    mockCookieMap.delete(name);
  }),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

vi.mock("@/config/env", () => ({
  env: {
    API_BASE_URL: "http://localhost:5000/api",
    API_TIMEOUT_MS: 20_000,
    AUTH_LOGIN_PATH: "/auth/login",
    AUTH_REGISTER_PATH: "/auth/register",
    AUTH_LOGOUT_PATH: "/auth/logout",
    AUTH_REFRESH_PATH: "/auth/refresh",
    AUTH_ME_PATH: "/auth/me",
    AUTH_COOKIE_SECURE: false,
    NODE_ENV: "test",
    NEXT_PUBLIC_APP_NAME: "Jadded",
    NEXT_PUBLIC_APP_ENV: "development",
    NEXT_PUBLIC_DEMO_MODE: false,
  },
}));

import { GET, POST } from "@/app/api/auth/[action]/route";

describe("BFF Auth Route ↔ .NET 10 API Contract", () => {
  beforeEach(() => {
    mockCookieMap.clear();
    vi.clearAllMocks();
  });

  it("POST /api/auth/register forwards to API, sets HttpOnly cookies, and returns User", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: "jwt-user-1",
            refreshToken: "ref-user-1",
            expiresIn: 3600,
            user: {
              id: "u-1",
              fullName: "Jadded Buyer",
              email: "buyer@jadded.eg",
              role: "User",
              roles: ["User"],
            },
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        fullName: "Jadded Buyer",
        email: "buyer@jadded.eg",
        password: "StrongPass123!",
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ action: "register" }) });
    const json = (await res.json()) as { user: { role: string } };

    expect(res.status).toBe(200);
    expect(json.user.role).toBe("User");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/register",
      expect.objectContaining({ method: "POST" })
    );
    expect(mockCookieMap.get("app_access_token")).toBe("jwt-user-1");
    expect(mockCookieMap.get("app_refresh_token")).toBe("ref-user-1");
  });

  it("POST /api/auth/login authenticates Admin and persists Admin role cookie", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: "jwt-admin-1",
            refreshToken: "ref-admin-1",
            expiresIn: 3600,
            user: {
              id: "a-1",
              fullName: "Jadded Admin",
              email: "admin@jadded.eg",
              role: "Admin",
              roles: ["Admin"],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "admin@jadded.eg",
        password: "Admin@123456",
      }),
    });

    const res = await POST(req, { params: Promise.resolve({ action: "login" }) });
    const json = (await res.json()) as { user: { role: string; roles: string[] } };

    expect(res.status).toBe(200);
    expect(json.user.role).toBe("Admin");
    expect(json.user.roles).toEqual(["Admin"]);
    expect(mockCookieMap.get("app_access_token")).toBe("jwt-admin-1");
  });

  it("GET /api/auth/me silently refreshes on 401 and returns refreshed user", async () => {
    mockCookieMap.set("app_access_token", "expired-jwt");
    mockCookieMap.set("app_refresh_token", "valid-refresh");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: "fresh-jwt",
              refreshToken: "fresh-refresh",
              expiresIn: 3600,
              user: {
                id: "a-1",
                fullName: "Jadded Admin",
                email: "admin@jadded.eg",
                role: "Admin",
                roles: ["Admin"],
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/auth/me");
    const res = await GET(req, { params: Promise.resolve({ action: "me" }) });
    const json = (await res.json()) as { user: { email: string } | null };

    expect(res.status).toBe(200);
    expect(json.user?.email).toBe("admin@jadded.eg");
    expect(mockCookieMap.get("app_access_token")).toBe("fresh-jwt");
    expect(mockCookieMap.get("app_refresh_token")).toBe("fresh-refresh");
  });

  it("POST /api/auth/logout calls upstream logout and clears cookies", async () => {
    mockCookieMap.set("app_access_token", "jwt-admin-1");
    mockCookieMap.set("app_refresh_token", "ref-admin-1");
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
    });
    const res = await POST(req, { params: Promise.resolve({ action: "logout" }) });

    expect(res.status).toBe(200);
    expect(mockCookieMap.has("app_access_token")).toBe(false);
    expect(mockCookieMap.has("app_refresh_token")).toBe(false);
  });

  it("POST /api/auth/delete-account forwards DELETE /api/auth/me and clears cookies", async () => {
    mockCookieMap.set("app_access_token", "jwt-user-1");
    mockCookieMap.set("app_refresh_token", "ref-user-1");
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/auth/delete-account", {
      method: "POST",
    });
    const res = await POST(req, {
      params: Promise.resolve({ action: "delete-account" }),
    });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/me",
      expect.objectContaining({ method: "DELETE" })
    );
    expect(mockCookieMap.has("app_access_token")).toBe(false);
  });
});
