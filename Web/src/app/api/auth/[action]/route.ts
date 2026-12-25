import { NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";
import {
  clearAuthCookies,
  getAccessToken,
  getRefreshToken,
  getSessionUser,
  setAuthCookies,
  setSessionUserCookie,
} from "@/lib/auth/session";
import type {
  AuthTokenResponse,
  AuthUser,
  GoogleOAuthResponse,
  RegisterResponse,
  ResendEmailOtpResponse,
} from "@/types/common";

type AuthAction =
  | "login"
  | "register"
  | "oauth-google"
  | "email-otp-verify"
  | "email-otp-resend"
  | "logout"
  | "refresh"
  | "me"
  | "delete-account"
  | "password-forgot"
  | "password-reset"
  | "password-change";

async function forwardToBackend(
  path: string,
  init: RequestInit
): Promise<Response> {
  const base = env.API_BASE_URL.replace(/\/$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return fetch(`${base}${cleanPath}`, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(env.API_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, application/problem+json",
      ...init.headers,
    },
    cache: "no-store",
  });
}

function requestIdHeaders(
  upstream: Response
): Record<string, string> | undefined {
  const headers: Record<string, string> = {};
  const id =
    upstream.headers.get("x-request-id") ??
    upstream.headers.get("x-correlation-id");
  if (id) {
    headers["X-Request-Id"] = id;
    headers["X-Correlation-Id"] = id;
  }
  const retryAfter = upstream.headers.get("retry-after");
  if (retryAfter) {
    headers["Retry-After"] = retryAfter;
  }
  return Object.keys(headers).length > 0 ? headers : undefined;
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

function errorEnvelope(code: string, message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      requestId: crypto.randomUUID(),
      error: { code, message },
    },
    { status }
  );
}

function backendUnreachable() {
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

function languageHeaders(request: NextRequest): Record<string, string> {
  const language = request.headers.get("accept-language");
  return language ? { "Accept-Language": language } : {};
}

/** `password-forgot` and `password-reset` (anonymous). */
async function handlePasswordRecovery(
  action: "password-forgot" | "password-reset",
  request: NextRequest
) {
  const body = (await request.json().catch(() => ({}))) as {
    email?: unknown;
    code?: unknown;
    newPassword?: unknown;
  };

  if (env.NEXT_PUBLIC_DEMO_MODE) {
    if (action === "password-forgot") {
      return NextResponse.json(
        { sent: true, cooldownSeconds: 60 },
        { status: 200 }
      );
    }
    if (String(body.code ?? "").trim() !== "123456") {
      return errorEnvelope(
        "OTP_INVALID_OR_EXPIRED",
        "Invalid or expired verification code.",
        400
      );
    }
    await clearAuthCookies();
    return NextResponse.json({ reset: true }, { status: 200 });
  }

  const isForgot = action === "password-forgot";
  try {
    const upstream = await forwardToBackend(
      isForgot ? "/auth/password/forgot" : "/auth/password/reset",
      {
        method: "POST",
        headers: languageHeaders(request),
        body: JSON.stringify(
          isForgot
            ? { email: body.email }
            : {
                email: body.email,
                code: body.code,
                newPassword: body.newPassword,
              }
        ),
      }
    );
    const payload = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return NextResponse.json(payload, {
        status: upstream.status,
        headers: requestIdHeaders(upstream),
      });
    }

    // A reset revokes every session of the account, so drop any local one;
    // otherwise the route guard would bounce the user away from /login.
    if (!isForgot) {
      await clearAuthCookies();
    }

    return NextResponse.json(unwrapEnvelope<unknown>(payload), {
      status: 200,
      headers: requestIdHeaders(upstream),
    });
  } catch {
    return backendUnreachable();
  }
}

/** `password-change` (signed in): stores the freshly issued token pair. */
async function handlePasswordChange(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    currentPassword?: unknown;
    newPassword?: unknown;
  };

  if (env.NEXT_PUBLIC_DEMO_MODE) {
    const user = (await getAccessToken()) ? await getSessionUser() : null;
    if (!user) {
      return NextResponse.json(
        { title: "Unauthorized", status: 401 },
        { status: 401 }
      );
    }
    if (body.currentPassword === "wrong") {
      return errorEnvelope(
        "PASSWORD_CURRENT_INVALID",
        "The current password is incorrect.",
        400
      );
    }
    if (body.currentPassword === body.newPassword) {
      return errorEnvelope(
        "PASSWORD_SAME_AS_CURRENT",
        "The new password must differ from the current one.",
        400
      );
    }
    await setAuthCookies({
      accessToken: `demo-jwt-${crypto.randomUUID()}`,
      refreshToken: `demo-refresh-${crypto.randomUUID()}`,
      user,
    });
    return NextResponse.json({ user }, { status: 200 });
  }

  const send = (accessToken: string) =>
    forwardToBackend("/auth/password/change", {
      method: "POST",
      headers: {
        ...languageHeaders(request),
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
      }),
    });

  try {
    let accessToken = await getAccessToken();
    let refreshed = false;
    if (!accessToken) {
      await tryRefreshForMe();
      accessToken = await getAccessToken();
      refreshed = true;
    }
    if (!accessToken) {
      return NextResponse.json(
        { title: "Unauthorized", status: 401 },
        { status: 401 }
      );
    }

    let upstream = await send(accessToken);
    if (upstream.status === 401 && !refreshed) {
      await tryRefreshForMe();
      const nextToken = await getAccessToken();
      if (nextToken && nextToken !== accessToken) {
        upstream = await send(nextToken);
      }
    }
    const payload = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return NextResponse.json(payload, {
        status: upstream.status,
        headers: requestIdHeaders(upstream),
      });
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

    return NextResponse.json(
      { user: tokens.user ?? null },
      { status: 200, headers: requestIdHeaders(upstream) }
    );
  } catch {
    return backendUnreachable();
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
    if (upstream.status === 403) {
      const errPayload = (await upstream.json().catch(() => ({}))) as {
        error?: { code?: string };
      };
      if (errPayload?.error?.code === "USER_BANNED") {
        await clearAuthCookies();
      }
      return NextResponse.json(
        { user: null },
        { status: 200, headers: requestIdHeaders(upstream) }
      );
    }
    if (!upstream.ok) {
      return NextResponse.json({ user: null }, { status: 200 });
    }
    const raw = await upstream.json();
    const user = unwrapEnvelope<AuthUser>(raw);
    if (user) {
      await setSessionUserCookie(user);
    }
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

  if (action === "password-forgot" || action === "password-reset") {
    return handlePasswordRecovery(action, request);
  }

  if (action === "password-change") {
    return handlePasswordChange(request);
  }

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

    let upstream: Response;
    try {
      upstream = await forwardToBackend(env.AUTH_REFRESH_PATH, {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      return NextResponse.json(
        { title: "Backend unreachable", status: 503 },
        { status: 503 }
      );
    }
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

      if (action === "register") {
        const demoRegister: RegisterResponse = {
          requiresEmailVerification: true,
          email,
          expiresInSeconds: 600,
          resendCooldownSeconds: 60,
        };
        return NextResponse.json(demoRegister, { status: 200 });
      }

      if (body.password === "wrong") {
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

      const isDemoAdmin = email === "admin@jadded.eg";
      const demoRole = isDemoAdmin ? "Admin" : "User";
      const demoUser: AuthUser = {
        id: crypto.randomUUID(),
        fullName: isDemoAdmin ? "Jadded Admin" : fullName,
        email,
        role: demoRole,
        roles: [demoRole],
        phoneNumber: typeof body.phoneNumber === "string" ? body.phoneNumber : null,
        isPhoneVerified: false,
        isEmailVerified: true,
        requiresProfileCompletion: false,
        accountType: "Individual",
        showroomName: null,
        isVerifiedMerchant: false,
        hasPassword: true,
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
        headers: languageHeaders(request),
        body: JSON.stringify(body),
      });
      const payload = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        return NextResponse.json(payload, {
          status: upstream.status,
          headers: requestIdHeaders(upstream),
        });
      }

      if (action === "register") {
        const registerData = unwrapEnvelope<RegisterResponse>(payload);
        return NextResponse.json(registerData, {
          status: 200,
          headers: requestIdHeaders(upstream),
        });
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

      return NextResponse.json(
        { user: tokens.user ?? null },
        { status: 200, headers: requestIdHeaders(upstream) }
      );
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

  if (action === "oauth-google") {
    const body = (await request.json().catch(() => ({}))) as {
      idToken?: unknown;
      attribution?: unknown;
    };
    const idToken =
      typeof body.idToken === "string" ? body.idToken.trim() : "";

    if (!idToken) {
      return NextResponse.json(
        {
          success: false,
          requestId: crypto.randomUUID(),
          error: {
            code: "OAUTH_TOKEN_INVALID",
            message: "Google ID token is required.",
          },
        },
        { status: 400 }
      );
    }

    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const demoUser: AuthUser = {
        id: crypto.randomUUID(),
        fullName: "Google Demo User",
        email: "google.demo@jadded.eg",
        role: "User",
        roles: ["User"],
        phoneNumber: null,
        isPhoneVerified: false,
        isEmailVerified: true,
        requiresProfileCompletion: true,
        accountType: "Individual",
        showroomName: null,
        isVerifiedMerchant: false,
        hasPassword: false,
      };

      await setAuthCookies({
        accessToken: `demo-jwt-${crypto.randomUUID()}`,
        refreshToken: `demo-refresh-${crypto.randomUUID()}`,
        user: demoUser,
      });

      const demoResponse: GoogleOAuthResponse = {
        user: demoUser,
        requiresProfileCompletion: true,
        isNewUser: true,
      };
      return NextResponse.json(demoResponse, { status: 200 });
    }

    try {
      const upstream = await forwardToBackend(env.AUTH_OAUTH_GOOGLE_PATH, {
        method: "POST",
        headers: languageHeaders(request),
        // The API validates the campaign data and ignores bad shapes.
        body: JSON.stringify({ idToken, attribution: body.attribution }),
      });
      const payload = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        return NextResponse.json(payload, {
          status: upstream.status,
          headers: requestIdHeaders(upstream),
        });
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

      const responseBody: GoogleOAuthResponse = {
        user: tokens.user ?? null,
        requiresProfileCompletion: Boolean(
          tokens.requiresProfileCompletion ??
            tokens.user?.requiresProfileCompletion
        ),
        isNewUser: Boolean(tokens.isNewUser),
      };

      return NextResponse.json(responseBody, {
        status: 200,
        headers: requestIdHeaders(upstream),
      });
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

  if (action === "email-otp-verify") {
    const body = (await request.json().catch(() => ({}))) as {
      email?: unknown;
      code?: unknown;
    };

    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const email = String(body.email ?? "demo@example.com").trim().toLowerCase();
      const code = String(body.code ?? "").trim();
      if (code !== "123456") {
        return NextResponse.json(
          {
            success: false,
            requestId: crypto.randomUUID(),
            error: {
              code: "OTP_INVALID_OR_EXPIRED",
              message: "Invalid or expired verification code.",
            },
          },
          { status: 400 }
        );
      }

      const demoUser: AuthUser = {
        id: crypto.randomUUID(),
        fullName: email.split("@")[0] || "Demo User",
        email,
        role: "User",
        roles: ["User"],
        phoneNumber: null,
        isPhoneVerified: false,
        isEmailVerified: true,
        requiresProfileCompletion: false,
        accountType: "Individual",
        showroomName: null,
        isVerifiedMerchant: false,
        hasPassword: true,
      };

      await setAuthCookies({
        accessToken: `demo-jwt-${crypto.randomUUID()}`,
        refreshToken: `demo-refresh-${crypto.randomUUID()}`,
        user: demoUser,
      });

      return NextResponse.json({ user: demoUser }, { status: 200 });
    }

    try {
      const upstream = await forwardToBackend(env.AUTH_EMAIL_OTP_VERIFY_PATH, {
        method: "POST",
        headers: languageHeaders(request),
        body: JSON.stringify({ email: body.email, code: body.code }),
      });
      const payload = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        return NextResponse.json(payload, {
          status: upstream.status,
          headers: requestIdHeaders(upstream),
        });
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

      return NextResponse.json(
        { user: tokens.user ?? null },
        { status: 200, headers: requestIdHeaders(upstream) }
      );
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

  if (action === "email-otp-resend") {
    const body = (await request.json().catch(() => ({}))) as {
      email?: unknown;
    };

    if (env.NEXT_PUBLIC_DEMO_MODE) {
      const demoResend: ResendEmailOtpResponse = {
        sent: true,
        cooldownSeconds: 60,
      };
      return NextResponse.json(demoResend, { status: 200 });
    }

    try {
      const upstream = await forwardToBackend(env.AUTH_EMAIL_OTP_RESEND_PATH, {
        method: "POST",
        headers: languageHeaders(request),
        body: JSON.stringify({ email: body.email }),
      });
      const payload = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        return NextResponse.json(payload, {
          status: upstream.status,
          headers: requestIdHeaders(upstream),
        });
      }

      const resendData = unwrapEnvelope<ResendEmailOtpResponse>(payload);
      return NextResponse.json(resendData, {
        status: 200,
        headers: requestIdHeaders(upstream),
      });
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
