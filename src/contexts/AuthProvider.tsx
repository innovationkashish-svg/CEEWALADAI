import { createContext, useEffect, useState, type ReactNode } from "react";
import type { AuthContextType, AuthUser, Result, SignupData } from "./auth.types";
import { apiUrl } from "@/lib/apiClient";
import { onRefresh } from "@/lib/refresh";
import { adoptGuestProgress } from "@/lib/ceeStats";
import { deviceId, deviceLabel } from "@/lib/deviceId";
import { isServerToken, SESSION_EXPIRED_EVENT, STUDENT_TOKEN_KEY } from "@/lib/studentAuth";

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Accounts live on the server. The browser only keeps the signed-in student and the session token.
const USER_KEY = "ceewala_auth_user";
const ID_KEY = "ceewala_saved_identifiers";
const GUEST_KEY = "ceewala_guest";

const lsGet = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const lsSet = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage blocked */ } };
const lsRemove = (key: string) => { try { localStorage.removeItem(key); } catch { /* storage blocked */ } };

function saveIdentifier(id: string) {
  try {
    const list: string[] = JSON.parse(lsGet(ID_KEY) || "[]");
    if (!list.includes(id)) lsSet(ID_KEY, JSON.stringify([id, ...list].slice(0, 5)));
  } catch { /* ignore */ }
}

async function postJson(path: string, body: Record<string, unknown>) {
  const response = await fetch(apiUrl(path), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data: data as Record<string, any> };
}

/** Server user → the shape the app keeps for the signed-in student. */
function fromServerUser(remote: Record<string, any>): AuthUser {
  const name = String(remote.name || remote.email || "Student");
  return {
    id: String(remote.id),
    fullName: name,
    name,
    username: String(remote.email || remote.phone || "student").split("@")[0],
    email: remote.email || null,
    phone: remote.phone || null,
    avatar: remote.avatarUrl || null,
    status: remote.status === "blocked" ? "blocked" : "active",
  };
}

function storedSession(): { user: AuthUser | null; token: string | null } {
  const token = lsGet(STUDENT_TOKEN_KEY);
  try {
    const user = JSON.parse(lsGet(USER_KEY) || "null") as AuthUser | null;
    if (user?.id && isServerToken(token)) return { user, token };
  } catch { /* damaged value */ }
  return { user: null, token: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(storedSession);
  const [isGuest, setIsGuest] = useState(() => lsGet(GUEST_KEY) === "1");
  const { user, token } = session;

  function persist(u: AuthUser, t: string) {
    setSession({ user: u, token: t });
    lsSet(STUDENT_TOKEN_KEY, t);
    lsSet(USER_KEY, JSON.stringify(u));
    lsRemove(GUEST_KEY);
    setIsGuest(false);
  }

  function clear() {
    setSession({ user: null, token: null });
    lsRemove(STUDENT_TOKEN_KEY);
    lsRemove(USER_KEY);
  }

  // Any student API call that comes back 401 (token expired, password changed elsewhere) signs out.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, clear);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clear);
  }, []);

  // Every minute (and when the tab comes back) ask the server whether this student may stay signed in.
  // Blocked, deleted or moved-to-another-device accounts are signed out.
  useEffect(() => {
    if (!user?.id || !token) return;
    let cancelled = false;
    const check = async () => {
      if (navigator.onLine === false) return;
      let response: Response;
      try {
        const query = new URLSearchParams({ userId: user.id, deviceId: deviceId(), deviceLabel: deviceLabel() });
        response = await fetch(apiUrl(`/api/session-user?${query}`), { cache: "no-store" });
      } catch { return; } // server unreachable: keep the session
      if (cancelled) return;
      const data = await response.json().catch(() => ({} as Record<string, any>));
      if (cancelled) return;
      // Only our own server's answer signs out: a plain 404 page means the API isn't running.
      if ([401, 403, 404].includes(response.status) && data?.success === false && (response.status !== 404 || data.deleted)) { clear(); return; }
      if (!response.ok || !data?.success || !data.user) return;
      const fresh = fromServerUser(data.user);
      if (JSON.stringify(fresh) !== JSON.stringify(user)) persist(fresh, token);
    };
    void check();
    const stopPull = onRefresh(check);
    const timer = window.setInterval(() => void check(), 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { cancelled = true; stopPull(); window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [user, token]);

  const startVerifiedSession = (remote: Record<string, any>, sessionToken?: string) => {
    if (!isServerToken(sessionToken)) {
      console.error("Sign-in response had no session token");
      return false;
    }
    const next = fromServerUser(remote);
    adoptGuestProgress(next.id);
    persist(next, sessionToken);
    if (next.email) saveIdentifier(next.email);
    return true;
  };

  const signup = async (data: SignupData): Promise<Result> => {
    const { ok, data: body } = await postJson("/api/signup", {
      name: data.fullName, email: data.email, phone: data.phone || "", password: data.password,
      deviceId: deviceId(), deviceLabel: deviceLabel(),
    });
    if (!ok || !body.success || !body.user || !startVerifiedSession(body.user, body.token)) {
      return { success: false, message: body.message || "Accounts aren't available right now. Please try again later." };
    }
    return { success: true, message: body.message || "Account created" };
  };

  const login = async (identifier: string, password: string): Promise<Result> => {
    const { ok, status, data: body } = await postJson("/api/login", { identifier, password, deviceId: deviceId(), deviceLabel: deviceLabel() });
    if (!ok || !body.success || !body.user || !startVerifiedSession(body.user, body.token)) {
      return { success: false, message: status === 401 ? "Incorrect email, phone or password." : body.message || "Sign in isn't available right now. Please try again later." };
    }
    saveIdentifier(identifier);
    return { success: true, message: "Welcome back!" };
  };

  const continueAsGuest = () => { lsSet(GUEST_KEY, "1"); setIsGuest(true); };
  const logout = () => { clear(); lsRemove(GUEST_KEY); setIsGuest(false); };

  /** Saves name / photo on the server; the screen updates at once and rolls back if the save fails. */
  const updateProfile = async (updates: Partial<Pick<AuthUser, "fullName" | "avatar">>): Promise<Result> => {
    if (!user || !token) return { success: false, message: "Not signed in" };
    const updated: AuthUser = { ...user, ...updates, name: updates.fullName ?? user.fullName };
    persist(updated, token);
    try {
      const { ok, data: body } = await postJson("/api/updateProfile", { id: user.id, name: updated.fullName, avatarUrl: updated.avatar || "" });
      if (!ok || !body.success) throw new Error(body.message || "Could not save your profile");
      return { success: true, message: body.message || "Profile updated" };
    } catch (error) {
      persist(user, token);
      return { success: false, message: error instanceof Error ? error.message : "Could not save your profile" };
    }
  };

  const deleteAccount = async (): Promise<Result> => {
    if (!user) return { success: false, message: "Not signed in" };
    try {
      const { ok, data: body } = await postJson("/api/delete-account", { userId: user.id, confirm: "DELETE" });
      if (!ok || !body.success) return { success: false, message: body.message || "Your account couldn't be deleted. Please try again." };
    } catch {
      return { success: false, message: "Couldn't reach the server. Check your connection and try again." };
    }
    try {
      // Progress and history are saved under the student's id.
      Object.keys(localStorage).filter((key) => key.includes(user.id)).forEach(lsRemove);
      const saved: string[] = JSON.parse(lsGet(ID_KEY) || "[]");
      lsSet(ID_KEY, JSON.stringify(saved.filter((id) => id.toLowerCase() !== user.email?.toLowerCase() && id !== user.phone)));
    } catch { /* storage blocked */ }
    logout();
    return { success: true, message: "Account deleted" };
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<Result> => {
    if (!user) return { success: false, message: "Not signed in" };
    if (newPassword.length < 6) return { success: false, message: "New password must be at least 6 characters" };
    const { ok, data: body } = await postJson("/api/updateProfile", {
      id: user.id, name: user.fullName, avatarUrl: user.avatar || "", currentPassword, password: newPassword,
    });
    if (!ok || !body.success) return { success: false, message: body.message || "Could not change your password" };
    // A password change ends older sessions and hands this device a new token.
    if (isServerToken(body.token)) persist(user, body.token);
    return { success: true, message: "Password changed" };
  };

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated: Boolean(user), isLoading: false, isGuest: isGuest && !user, continueAsGuest, signup, login, startVerifiedSession, logout, updateProfile, changePassword, deleteAccount }}>
      {children}
    </AuthContext.Provider>
  );
}
