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
    AUTH_OAUTH_GOOGLE_PATH: "/auth/oauth/google",
    AUTH_EMAIL_OTP_VERIFY_PATH: "/auth/email-otp/verify",
    AUTH_EMAIL_OTP_RESEND_PATH: "/auth/email-otp/resend",
    AUTH_LOGOUT_PATH: "/auth/logout",
    AUTH_REFRESH_PATH: "/auth/refresh",
    AUTH_ME_PATH: "/auth/me",
    AUTH_COOKIE_SECURE: false,
    NODE_ENV: "test",
    NEXT_PUBLIC_APP_NAME: "Jadded",
    NEXT_PUBLIC_APP_ENV: "development",
    NEXT_PUBLIC_DEMO_MODE: false,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: undefined,
  },
}));

import { GET, POST } from "@/app/api/auth/[action]/route";
import { resetRefreshCache } from "@/lib/auth/refresh";

describe("BFF Auth Route ↔ .NET 10 API Contract", () => {
  beforeEach(() => {
    mockCookieMap.clear();
    vi.clearAllMocks();
  });

  it("POST /api/auth/register forwards to API, does NOT set cookies, and returns RegisterResponse", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            requiresEmailVerification: true,
            email: "buyer@jadded.eg",
            expiresInSeconds: 600,
            resendCooldownSeconds: 60,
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
    const json = (await res.json()) as {
      requiresEmailVerification: boolean;
      email: string;
      expiresInSeconds: number;
      resendCooldownSeconds: number;
    };

    expect(res.status).toBe(200);
    expect(json).toEqual({
      requiresEmailVerification: true,
      email: "buyer@jadded.eg",
      expiresInSeconds: 600,
      resendCooldownSeconds: 60,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/register",
      expect.objectContaining({ method: "POST" })
    );
    expect(mockCookieMap.get("app_access_token")).toBeUndefined();
    expect(mockCookieMap.get("app_refresh_token")).toBeUndefined();
  });

  it("POST /api/auth/register forwards Retry-After and X-Request-Id on 429", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          requestId: "req-register-429",
          error: {
            code: "OTP_RATE_LIMITED",
            message: "Too many OTP requests.",
          },
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "30",
            "X-Request-Id": "req-register-429",
          },
        }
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

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
    expect(res.headers.get("X-Request-Id")).toBe("req-register-429");
  });

  it("POST /api/auth/email-otp-verify forwards code, sets HttpOnly cookies on 200, and returns user", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: "jwt-verified-1",
            refreshToken: "ref-verified-1",
            expiresIn: 3600,
            user: {
              id: "u-1",
              fullName: "Jadded Buyer",
              email: "buyer@jadded.eg",
              role: "User",
              roles: ["User"],
              isEmailVerified: true,
              requiresProfileCompletion: false,
            },
          },
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "X-Request-Id": "req-otp-verify-1",
          },
        }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest(
      "http://localhost:3000/api/auth/email-otp-verify",
      {
        method: "POST",
        body: JSON.stringify({
          email: "buyer@jadded.eg",
          code: "123456",
        }),
      }
    );

    const res = await POST(req, {
      params: Promise.resolve({ action: "email-otp-verify" }),
    });
    const json = (await res.json()) as {
      user: { email: string; isEmailVerified: boolean };
    };

    expect(res.status).toBe(200);
    expect(res.headers.get("X-Request-Id")).toBe("req-otp-verify-1");
    expect(json.user.email).toBe("buyer@jadded.eg");
    expect(json.user.isEmailVerified).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/email-otp/verify",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "buyer@jadded.eg", code: "123456" }),
      })
    );
    expect(mockCookieMap.get("app_access_token")).toBe("jwt-verified-1");
    expect(mockCookieMap.get("app_refresh_token")).toBe("ref-verified-1");
  });

  it("POST /api/auth/email-otp-resend forwards Retry-After and X-Request-Id on 429", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          requestId: "req-otp-resend-429",
          error: {
            code: "OTP_RATE_LIMITED",
            message: "Too many OTP requests.",
          },
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "45",
            "X-Request-Id": "req-otp-resend-429",
          },
        }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest(
      "http://localhost:3000/api/auth/email-otp-resend",
      {
        method: "POST",
        body: JSON.stringify({ email: "buyer@jadded.eg" }),
      }
    );

    const res = await POST(req, {
      params: Promise.resolve({ action: "email-otp-resend" }),
    });

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("45");
    expect(res.headers.get("X-Request-Id")).toBe("req-otp-resend-429");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/email-otp/resend",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "buyer@jadded.eg" }),
      })
    );
  });

  it("POST /api/auth/oauth-google forwards idToken, sets cookies on 200, and returns profile completion flags", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: "jwt-google-1",
            refreshToken: "ref-google-1",
            expiresIn: 3600,
            requiresProfileCompletion: true,
            isNewUser: true,
            user: {
              id: "g-1",
              fullName: "Google Buyer",
              email: "google@jadded.eg",
              role: "User",
              roles: ["User"],
              isEmailVerified: true,
              requiresProfileCompletion: true,
            },
          },
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "X-Request-Id": "req-google-1",
          },
        }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/auth/oauth-google", {
      method: "POST",
      body: JSON.stringify({ idToken: "google-id-token-123" }),
    });

    const res = await POST(req, {
      params: Promise.resolve({ action: "oauth-google" }),
    });
    const json = (await res.json()) as {
      user: { email: string };
      requiresProfileCompletion: boolean;
      isNewUser: boolean;
    };

    expect(res.status).toBe(200);
    expect(res.headers.get("X-Request-Id")).toBe("req-google-1");
    expect(json.user.email).toBe("google@jadded.eg");
    expect(json.requiresProfileCompletion).toBe(true);
    expect(json.isNewUser).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/oauth/google",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ idToken: "google-id-token-123" }),
      })
    );
    expect(mockCookieMap.get("app_access_token")).toBe("jwt-google-1");
    expect(mockCookieMap.get("app_refresh_token")).toBe("ref-google-1");
  });

  it("GET /api/auth/me syncs session cookie and clears cookies on 403 USER_BANNED", async () => {
    mockCookieMap.set("app_access_token", "valid-jwt");
    mockCookieMap.set("app_refresh_token", "valid-refresh");

    const okFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            id: "u-1",
            fullName: "Updated Name",
            email: "u@jadded.eg",
            roles: ["User"],
            requiresProfileCompletion: false,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", okFetch);

    const okRes = await GET(new NextRequest("http://localhost:3000/api/auth/me"), {
      params: Promise.resolve({ action: "me" }),
    });
    expect(okRes.status).toBe(200);
    expect(mockCookieMap.get("app_session_user")).toContain("Updated Name");

    const bannedFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: "USER_BANNED", message: "Account banned." },
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", bannedFetch);

    const bannedRes = await GET(
      new NextRequest("http://localhost:3000/api/auth/me"),
      { params: Promise.resolve({ action: "me" }) }
    );
    const bannedJson = (await bannedRes.json()) as { user: null };
    expect(bannedRes.status).toBe(200);
    expect(bannedJson.user).toBeNull();
    expect(mockCookieMap.get("app_access_token")).toBeUndefined();
    expect(mockCookieMap.get("app_session_user")).toBeUndefined();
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
      body: JSON.stringify({ password: "StrongPass123!", extra: "dropped" }),
    });
    const res = await POST(req, {
      params: Promise.resolve({ action: "delete-account" }),
    });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/me",
      expect.objectContaining({
        method: "DELETE",
        body: JSON.stringify({ password: "StrongPass123!" }),
      })
    );
    expect(mockCookieMap.has("app_access_token")).toBe(false);
  });
});

describe("BFF password actions", () => {
  beforeEach(() => {
    mockCookieMap.clear();
    vi.clearAllMocks();
  });

  const post = (action: string, body: unknown) =>
    POST(
      new NextRequest(`http://localhost:3000/api/auth/${action}`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ action }) }
    );

  it("password-change stores the returned tokens in the cookies", async () => {
    mockCookieMap.set("app_access_token", "old-jwt");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { accessToken: "new-jwt", refreshToken: "new-ref" },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await post("password-change", {
      currentPassword: "OldPass123",
      newPassword: "NewPass123",
    });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/auth/password/change",
      expect.objectContaining({ method: "POST" })
    );
    expect(mockCookieMap.get("app_access_token")).toBe("new-jwt");
    expect(mockCookieMap.get("app_refresh_token")).toBe("new-ref");
  });

  it("password-reset clears any local session on success", async () => {
    mockCookieMap.set("app_access_token", "old-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, data: { reset: true } }), {
          status: 200,
        })
      )
    );

    const res = await post("password-reset", {
      email: "buyer@jadded.eg",
      code: "123456",
      newPassword: "NewPass123",
    });

    expect(await res.json()).toEqual({ reset: true });
    expect(mockCookieMap.has("app_access_token")).toBe(false);
  });
});

describe("BFF language forwarding", () => {
  beforeEach(() => {
    mockCookieMap.clear();
    vi.clearAllMocks();
  });

  it.each([
    ["register", { email: "buyer@jadded.eg" }],
    ["oauth-google", { idToken: "google-id-token" }],
    ["email-otp-resend", { email: "buyer@jadded.eg" }],
  ])("%s forwards Accept-Language to the API", async (action, body) => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await POST(
      new NextRequest(`http://localhost:3000/api/auth/${action}`, {
        method: "POST",
        // The browser header is ignored in favour of the site cookie.
        headers: { "Accept-Language": "fr", cookie: "jadded_lang=en" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ action }) }
    );

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).toMatchObject({ "Accept-Language": "en" });
  });
});

describe("BFF delete-account and busy refresh", () => {
  beforeEach(() => {
    mockCookieMap.clear();
    vi.clearAllMocks();
    resetRefreshCache();
    mockCookieMap.set("app_access_token", "jwt");
    mockCookieMap.set("app_refresh_token", "ref");
  });

  const post = (action: string, body?: unknown) =>
    POST(
      new NextRequest(`http://localhost:3000/api/auth/${action}`, {
        method: "POST",
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      { params: Promise.resolve({ action }) }
    );

  const answer = (status: number, code: string, headers = {}) =>
    new Response(JSON.stringify({ success: false, error: { code } }), {
      status,
      headers,
    });

  it("forwards the social proof", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await post("delete-account", { provider: "google", idToken: "fresh" });

    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      body: JSON.stringify({ provider: "google", idToken: "fresh" }),
    });
  });

  it.each([
    [400, "PASSWORD_CURRENT_INVALID"],
    [403, "REAUTH_FAILED"],
    [429, "TOO_MANY_ATTEMPTS"],
  ])("passes %s %s through and stays signed in", async (status, code) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(answer(status, code, { "Retry-After": "120" }))
    );

    const res = await post("delete-account", { password: "x" });

    expect(res.status).toBe(status);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(await res.json()).toMatchObject({ error: { code } });
    expect(mockCookieMap.get("app_refresh_token")).toBe("ref");
  });

  it.each(["refresh", "me"])(
    "%s keeps the cookies on 409 REFRESH_ALREADY_ROTATED",
    async (action) => {
      mockCookieMap.delete("app_access_token");
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(answer(409, "REFRESH_ALREADY_ROTATED"))
      );

      const res =
        action === "me"
          ? await GET(new NextRequest("http://localhost:3000/api/auth/me"), {
              params: Promise.resolve({ action }),
            })
          : await post(action);

      expect(res.status).toBe(503);
      expect(res.headers.get("Retry-After")).toBe("1");
      expect(mockCookieMap.get("app_refresh_token")).toBe("ref");
    }
  );
});
