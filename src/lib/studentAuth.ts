/**
 * Student session token from the server (/api/login, /api/google-auth, /api/verify-signup-otp).
 *
 * installStudentAuthFetch() wraps window.fetch once so every request to our own /api/ routes carries
 * `Authorization: Bearer <token>`, unless the caller already set an Authorization header (admin calls do).
 * When a student route answers 401 the session is over: a "ceewala-session-expired" event is fired and
 * AuthProvider signs the student out.
 */

export const STUDENT_TOKEN_KEY = "ceewala_jwt_token";
export const SESSION_EXPIRED_EVENT = "ceewala-session-expired";
const TOKEN_PREFIX = "st1.";

/** Routes that check the student token (mirrors STUDENT_ROUTES in lib/api-app.ts). */
const STUDENT_PATHS = new Set([
  "/api/session-user", "/api/register-push-token", "/api/cee-attempt", "/api/cee-leaderboard",
  "/api/community-posts", "/api/community-upload-sign", "/api/community-like", "/api/community-comments",
  "/api/community-delete", "/api/updateProfile", "/api/profile-upload-sign",
  "/api/delete-account", "/api/community-report", "/api/community-block", "/api/community-blocks",
  "/api/community-unblock", "/api/community-terms",
]);

/** A real server-issued token, or "" (older sign-ins stored a placeholder that the server rejects). */
export function getStudentToken(): string {
  try {
    const token = localStorage.getItem(STUDENT_TOKEN_KEY) || "";
    return isServerToken(token) ? token : "";
  } catch {
    return "";
  }
}

export function isServerToken(token: string | null | undefined): token is string {
  return typeof token === "string" && token.startsWith(TOKEN_PREFIX);
}

/** Path of a request to our own API, or null for anything else (Google, Supabase...). */
function ownApiPath(url: string): string | null {
  try {
    const parsed = new URL(url, window.location.href);
    const apiBase = String(import.meta.env.VITE_API_BASE_URL || "").trim();
    const ours = parsed.origin === window.location.origin
      || (apiBase && parsed.origin === new URL(apiBase).origin);
    return ours && parsed.pathname.startsWith("/api/") ? parsed.pathname : null;
  } catch {
    return null;
  }
}

let installed = false;

export function installStudentAuthFetch() {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") return;
  installed = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = ownApiPath(url);
    const token = path ? getStudentToken() : "";
    let sentToken = false;

    if (token) {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      if (!headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`);
        sentToken = true;
        if (input instanceof Request && !init) input = new Request(input, { headers });
        else init = { ...init, headers };
      }
    }

    const response = await originalFetch(input, init);
    if (response.status === 401 && sentToken && path && STUDENT_PATHS.has(path)) {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
    return response;
  };
}
