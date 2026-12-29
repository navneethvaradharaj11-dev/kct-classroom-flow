/**
 * auth-server.ts
 * TanStack Start server functions for hardened password auth, HttpOnly session
 * cookies, CSRF validation, and session lifecycle management.
 */

import { createServerFn } from "@tanstack/react-start";

function resolveClientIpFromHeaders(getHeader: (name: string) => string | undefined): string {
  const realIp = getHeader("x-real-ip")?.trim();
  if (realIp) return realIp;
  const vercelIp = getHeader("x-vercel-ip")?.trim();
  if (vercelIp) return vercelIp;
  const forwarded = getHeader("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "127.0.0.1";
}

export const registerPasswordServerFn = createServerFn({ method: "POST" })
  .validator((data: { email: string; password: string; fullName: string }) => data)
  .handler(async ({ data }) => {
    const [
      { getRequestHeader, setResponseHeader, setResponseStatus },
      sec,
    ] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./auth-security.server"),
    ]);

    const headers = { get: (name: string) => getRequestHeader(name) };
    try {
      const store = sec.createSupabaseAuthStore();
      const result = await sec.registerWithPassword(
        data,
        headers,
        resolveClientIpFromHeaders(getRequestHeader),
        { store },
      );
      setResponseHeader("Set-Cookie", result.cookies);
      return { user: result.user, csrfToken: result.csrfToken, expiresAt: result.expiresAt };
    } catch (err) {
      if (err instanceof sec.AuthSecurityError) {
        setResponseStatus(err.status);
        throw new Error(err.message);
      }
      setResponseStatus(500);
      throw new Error("Registration failed.");
    }
  });

export const loginPasswordServerFn = createServerFn({ method: "POST" })
  .validator((data: { email: string; password: string }) => data)
  .handler(async ({ data }) => {
    const [
      { getRequestHeader, setResponseHeader, setResponseStatus },
      sec,
    ] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./auth-security.server"),
    ]);

    const headers = { get: (name: string) => getRequestHeader(name) };
    try {
      const store = sec.createSupabaseAuthStore();
      const result = await sec.loginWithPassword(
        data,
        headers,
        resolveClientIpFromHeaders(getRequestHeader),
        { store },
      );
      setResponseHeader("Set-Cookie", result.cookies);
      return { user: result.user, csrfToken: result.csrfToken, expiresAt: result.expiresAt };
    } catch (err) {
      if (err instanceof sec.AuthSecurityError) {
        setResponseStatus(err.status);
        throw new Error(err.message);
      }
      setResponseStatus(500);
      throw new Error("Authentication failed.");
    }
  });

export const changePasswordServerFn = createServerFn({ method: "POST" })
  .validator((data: { currentPassword: string; newPassword: string }) => data)
  .handler(async ({ data }) => {
    const [
      { getRequestHeader, setResponseHeader, setResponseStatus },
      sec,
    ] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./auth-security.server"),
    ]);

    const headers = { get: (name: string) => getRequestHeader(name) };
    try {
      const store = sec.createSupabaseAuthStore();
      const result = await sec.changeUserPassword(data, headers, { store });
      setResponseHeader("Set-Cookie", result.cookies);
      return { success: true };
    } catch (err) {
      if (err instanceof sec.AuthSecurityError) {
        setResponseStatus(err.status);
        throw new Error(err.message);
      }
      setResponseStatus(500);
      throw new Error("Failed to change password.");
    }
  });

export const getAuthSessionServerFn = createServerFn({ method: "GET" }).handler(async () => {
  const [{ getRequestHeader, setResponseStatus }, sec] = await Promise.all([
    import("@tanstack/react-start/server"),
    import("./auth-security.server"),
  ]);

  const headers = { get: (name: string) => getRequestHeader(name) };
  try {
    const store = sec.createSupabaseAuthStore();
    const { user, session } = await sec.requireAuthenticatedSession(headers, { store });
    return {
      authenticated: true,
      csrfToken: session.csrf_token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        isVerified: user.is_verified,
        status: user.status,
      },
    };
  } catch (err) {
    if (err instanceof sec.AuthSecurityError) {
      setResponseStatus(err.status);
      return { authenticated: false as const };
    }
    setResponseStatus(500);
    return { authenticated: false as const };
  }
});

export const logoutSessionServerFn = createServerFn({ method: "POST" }).handler(async () => {
  const [{ getRequestHeader, setResponseHeader, setResponseStatus }, sec] = await Promise.all([
    import("@tanstack/react-start/server"),
    import("./auth-security.server"),
  ]);

  const headers = { get: (name: string) => getRequestHeader(name) };
  try {
    const store = sec.createSupabaseAuthStore();
    const result = await sec.logoutSession(headers, { store });
    setResponseHeader("Set-Cookie", result.cookies);
    return { success: true };
  } catch (err) {
    if (err instanceof sec.AuthSecurityError) {
      setResponseStatus(err.status);
      throw new Error(err.message);
    }
    setResponseStatus(500);
    throw new Error("Logout failed.");
  }
});
