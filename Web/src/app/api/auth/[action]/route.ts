import { NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";
import {
  clearAuthCookies,
  getAccessToken,
  getRefreshToken,
  getSessionUser,
  setAuthCookies,
} from "@/lib/auth/session";
import type { AuthTokenResponse, AuthUser } from "@/types/common";

type AuthAction = "login" | "register" | "logout" | "refresh" | "me" | "delete-account";

async function forwardToBackend(
  path: string,
  init: RequestInit
): Promise<Response> {
  const base = env.API_BASE_URL.replace(/\/$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return fetch(`${base}${cleanPath}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, application/problem+json",
      ...init.headers,
    },
    cache: "no-store",
  });
}

function requestIdHeaders(upstream: Response): Record<string, string> | undefined {
  const id = upstream.headers.get("x-request-id") ?? upstream.headers.get("x-correlation-id");
  return id ? { "X-Request-Id": id, "X-Correlation-Id": id } : undefined;
}

function unwrapEnvelope<T>(payload: unknown): T {
  if (
    payload &&
    typeof payload === "object" &&
    "success" in payload &&
    (payload as { success?: unknown }).success === true &&
    "data" in payload
  ) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

async function tryRefreshForMe(): Promise<AuthUser | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  try {
    const refreshRes = await forwardToBackend(env.AUTH_REFRESH_PATH, {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
    if (!refreshRes.ok) {
      await clearAuthCookies();
      return null;
    }

    const payload = await refreshRes.json().catch(() => ({}));
    const tokens = unwrapEnvelope<AuthTokenResponse>(payload);
    if (!tokens.accessToken) {
      await clearAuthCookies();
      return null;
    }

    await setAuthCookies({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: tokens.user,
      accessTokenMaxAge: tokens.expiresIn,
    });

    if (tokens.user) {
      return tokens.user;
    }

    const meRes = await forwardToBackend(env.AUTH_ME_PATH, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    });
    if (!meRes.ok) return null;
    const raw = await meRes.json();
    return unwrapEnvelope<AuthUser>(raw);
  } catch {
    return null;
  }
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  if (action !== "me") {
    return NextResponse.json({ title: "Not found", status: 404 }, { status: 404 });
  }

  const token = await getAccessToken();

  if (env.NEXT_PUBLIC_DEMO_MODE) {
    if (!token) {
      return NextResponse.json({ user: null }, { status: 200 });
    }
    const user = await getSessionUser();
    return NextResponse.json({ user }, { status: 200 });
  }

  if (!token) {
    const refreshedUser = await tryRefreshForMe();
    return NextResponse.json({ user: refreshedUser }, { status: 200 });
  }

  try {
    const upstream = await forwardToBackend(env.AUTH_ME_PATH, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (upstream.status === 401) {
      const refreshedUser = await tryRefreshForMe();
      return NextResponse.json({ user: refreshedUser }, { status: 200 });
    }
    if (!upstream.ok) {
      return NextResponse.json({ user: null }, { status: 200 });
    }
    const raw = await upstream.json();
    const user = unwrapEnvelope<AuthUser>(raw);
    return NextResponse.json({ user }, { status: 200, headers: requestIdHeaders(upstream) });
  } catch {
    return NextResponse.json({ user: null }, { status: 200 });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = (await context.params) as { action: AuthAction };

  if (action === "delete-account") {
    const accessToken = await getAccessToken();

    if (!env.NEXT_PUBLIC_DEMO_MODE) {
      if (!accessToken) {
        return NextResponse.json(
          { title: "Unauthorized", status: 401 },
          { status: 401 }
        );
      }

      try {
        const upstream = await forwardToBackend(env.AUTH_ME_PATH, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!upstream.ok) {
          const payload = await upstream.json().catch(() => ({}));
          return NextResponse.json(payload, { status: upstream.status, headers: requestIdHeaders(upstream) });
        }
      } catch {
        return NextResponse.json(
          { title: "Backend unreachable", status: 503 },
          { status: 503 }
        );
      }
    }

    await clearAuthCookies();
    return NextResponse.json({ success: true }, { status: 200 });
  }

  if (action === "logout") {
    const accessToken = await getAccessToken();
    const refreshToken = await getRefreshToken();

    if (!env.NEXT_PUBLIC_DEMO_MODE && accessToken) {
      try {
        await forwardToBackend(env.AUTH_LOGOUT_PATH, {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ refreshToken: refreshToken ?? null }),
        });
      } catch {
        // Always clear cookies even if upstream logout fails
      }
    }

    await clearAuthCookies();
    return NextResponse.json({ success: true }, { status: 200 });
  }

  if (action === "refresh") {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      await clearAuthCookies();
      return NextResponse.json(
        { title: "Session expired", status: 401 },
        { status: 401 }
      );
    }

    if (env.NEXT_PUBLIC_DEMO_MODE) {
      await setAuthCookies({
        accessToken: `demo-access-${Date.now()}`,
        refreshToken: `demo-refresh-${Date.now()}`,
      });
      return NextResponse.json({ refreshed: true }, { status: 200 });
    }

    const upstream = await forwardToBackend(env.AUTH_REFRESH_PATH, {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      await clearAuthCookies();
      return NextResponse.json(payload, { status: upstream.status, headers: requestIdHeaders(upstream) });
    }
    const tokens = unwrapEnvelope<AuthTokenResponse>(payload);
    await setAuthCookies({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: tokens.user,
      accessTokenMaxAge: tokens.expiresIn,
    });
    return NextResponse.json({ refreshed: true }, { status: 200, headers: requestIdHeaders(upstream) });
  }

  if (action === "login" || action === "register") {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const email = String(body.email ?? "demo@example.com").trim().toLowerCase();
      const fullName =
        String(body.fullName ?? "").trim() || email.split("@")[0] || "Demo User";

      if (action === "login" && body.password === "wrong") {
        return NextResponse.json(
          {
            title: "Invalid credentials",
            detail: "The email or password you entered is incorrect.",
            status: 401,
            traceId: crypto.randomUUID(),
          },
          { status: 401 }
        );
      }

      const isDemoAdmin =
        action === "login" && email === "admin@jadded.eg";
      const demoRole = isDemoAdmin ? "Admin" : "User";
      const isDemoMerchant =
        action === "register" && body.accountType === "Merchant";
      const demoUser: AuthUser = {
        id: crypto.randomUUID(),
        fullName: isDemoAdmin ? "Jadded Admin" : fullName,
        email,
        role: demoRole,
        roles: [demoRole],
        phoneNumber: typeof body.phoneNumber === "string" ? body.phoneNumber : null,
        isPhoneVerified: false,
        accountType: isDemoMerchant ? "Merchant" : "Individual",
        showroomName:
          isDemoMerchant && typeof body.showroomName === "string"
            ? body.showroomName
            : null,
        isVerifiedMerchant: false,
      };

      await setAuthCookies({
        accessToken: `demo-jwt-${crypto.randomUUID()}`,
        refreshToken: `demo-refresh-${crypto.randomUUID()}`,
        user: demoUser,
      });

      return NextResponse.json({ user: demoUser }, { status: 200 });
    }

    const endpoint =
      action === "login" ? env.AUTH_LOGIN_PATH : env.AUTH_REGISTER_PATH;

    try {
      const upstream = await forwardToBackend(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const payload = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        return NextResponse.json(payload, { status: upstream.status, headers: requestIdHeaders(upstream) });
      }

      const tokens = unwrapEnvelope<AuthTokenResponse>(payload);
      if (tokens.accessToken) {
        await setAuthCookies({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          user: tokens.user,
          accessTokenMaxAge: tokens.expiresIn,
        });
      }

      return NextResponse.json({ user: tokens.user ?? null }, { status: 200, headers: requestIdHeaders(upstream) });
    } catch {
      return NextResponse.json(
        {
          title: "Backend unreachable",
          detail:
            "Could not connect to the ASP.NET Core API. Verify API_BASE_URL in .env.local or enable NEXT_PUBLIC_DEMO_MODE=true.",
          status: 503,
          traceId: crypto.randomUUID(),
        },
        { status: 503 }
      );
    }
  }

  return NextResponse.json({ title: "Not found", status: 404 }, { status: 404 });
}
