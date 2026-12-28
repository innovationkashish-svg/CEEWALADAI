import { apiUrl } from "@/lib/apiClient";

const ADMIN_PIN_KEY = "ceewala-admin-session-pin";
let cachedToken = "";
/** True once the admin panel has been unlocked in this tab. */
export function hasAdminSession() { try { return Boolean(sessionStorage.getItem(ADMIN_PIN_KEY)); } catch { return false; } }
export function rememberAdminPin(pin: string) { sessionStorage.setItem(ADMIN_PIN_KEY, pin); cachedToken = ""; }
async function token() {
  if (cachedToken) return cachedToken;
  const password = sessionStorage.getItem(ADMIN_PIN_KEY) || "";
  if (!password) throw new Error("Unlock the admin panel again to enable background push");
  const response = await fetch(apiUrl("/api/admin/login"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "ceeadmin", password }) });
  const data = await response.json();
  if (!response.ok || !data?.session?.token) throw new Error(data?.message || "Admin push authentication failed");
  cachedToken = data.session.token;
  return cachedToken;
}
export async function adminApiRequest(path: string, body: Record<string, unknown>) {
  const adminToken = await token();
  const response = await fetch(apiUrl(path), { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { cachedToken = ""; throw new Error(data?.message || "Admin request failed"); }
  return data;
}

// app_settings is read-only for the public key; admins write through the server.
export async function saveAppSetting(key: "app_control" | "notification_broadcast" | "cee_battle_pool", value: unknown) {
  return adminApiRequest("/api/app-setting", { key, value: JSON.stringify(value) });
}

export async function sendBackgroundPush(input: { title: string; body: string; imageUrl?: string; audience?: "all" | "selected"; screen?: string; userIds?: string[]; notificationId?: string }) {
  return adminApiRequest("/api/sendPushNotification", input);
}