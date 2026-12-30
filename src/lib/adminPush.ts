import { apiUrl } from "@/lib/apiClient";

// The signed pass from /api/admin/login. Only in memory: closing or reloading the page signs the admin out,
// and neither the pass nor the password is ever stored in the browser.
let adminToken = "";
let weakPassword = false;
export const adminPasswordIsWeak = () => weakPassword;

/** Signs in with the admin password. Throws with a message to show when it's refused. */
export async function adminLogin(password: string) {
  const response = await fetch(apiUrl("/api/admin/login"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "ceeadmin", password }) });
  const data = await response.json().catch(() => null);
  if (response.status === 401) throw new Error("Wrong password. Please try again.");
  if (response.status === 429) throw new Error("Too many attempts. Wait 15 minutes and try again.");
  if (!response.ok || !data?.session?.token) throw new Error(data?.message || "Could not sign in. Try again.");
  adminToken = data.session.token;
  weakPassword = Boolean(data.session.weakPassword);
}

export async function adminApiRequest(path: string, body: Record<string, unknown>) {
  if (!adminToken) throw new Error("Reload this page and sign in again.");
  const response = await fetch(apiUrl(path), { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) throw new Error("Your admin session has ended. Reload this page and sign in again.");
  if (!response.ok) throw new Error(data?.message || "Admin request failed");
  return data;
}

// app_settings is read-only for the public key; admins write through the server.
export async function saveAppSetting(key: "app_control" | "notification_broadcast" | "cee_battle_pool", value: unknown) {
  return adminApiRequest("/api/app-setting", { key, value: JSON.stringify(value) });
}

export async function sendBackgroundPush(input: { title: string; body: string; imageUrl?: string; audience?: "all" | "selected"; link?: string; userIds?: string[]; notificationId?: string }) {
  return adminApiRequest("/api/sendPushNotification", input);
}
