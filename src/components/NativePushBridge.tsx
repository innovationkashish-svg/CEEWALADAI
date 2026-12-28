import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { useNavigate } from "@tanstack/react-router";
import { onTrayNotificationOpened, showTrayNotification } from "@/lib/nativeTray";
import { apiUrl } from "@/lib/apiClient";
import { deviceId } from "@/lib/deviceId";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications, type NotificationType } from "@/contexts/NotificationContext";

const TOKEN_KEY = "ceewala-push-token";
const CHANNEL_ID = "cee-wala-dai-alerts";
function target(data: Record<string, unknown> | undefined) { const link = String(data?.link || ""); if (link.startsWith("/")) return link; return "/"; }
async function registerToken(token: string, userId: string) { const response = await fetch(apiUrl("/api/register-push-token"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, userId, deviceId: deviceId(), deviceLabel: navigator.userAgent.slice(0, 120), platform: Capacitor.getPlatform() }) }); if (!response.ok) throw new Error("Push token registration failed"); }

export function NativePushBridge() {
  const { user } = useAuth();
  const { add } = useNotifications();
  const navigate = useNavigate();
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("PushNotifications")) return;
    let active = true;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const setup = async () => {
      await PushNotifications.createChannel({ id: CHANNEL_ID, name: "CEE Wala Dai Alerts", description: "New tests, papers and updates", importance: 5, visibility: 1, vibration: true, sound: "cee_alert.wav", lights: true, lightColor: "#6D28D9" });
      handles.push(await PushNotifications.addListener("registration", ({ value }) => { if (!active) return; localStorage.setItem(TOKEN_KEY, value); void registerToken(value, user?.id || "").catch(console.warn); }));
      handles.push(await PushNotifications.addListener("registrationError", error => console.error("FCM registration error", error)));
      handles.push(await PushNotifications.addListener("pushNotificationReceived", notification => { if (!active) return; const data = (notification.data || {}) as Record<string, unknown>; const title = notification.title || "CEE Wala Dai"; const body = notification.body || "New update available"; const stableFallbackId = `push-${btoa(unescape(encodeURIComponent(`${title}|${body}|${String(data.sentAt || "")}`))).replace(/[^a-zA-Z0-9]/g, "").slice(0, 48)}`; const id = String(data.notificationId || notification.id || stableFallbackId); add({ id, type: String(data.type || "system") as NotificationType, title, body, link: target(data) }); void showTrayNotification({ id, title, body, link: target(data), imageUrl: String(data.imageUrl || "") || undefined }); }));
      handles.push(await PushNotifications.addListener("pushNotificationActionPerformed", action => { navigate({ href: target(action.notification.data as Record<string, unknown>) }); }));
      let permission = await PushNotifications.checkPermissions();
      if (permission.receive === "prompt") permission = await PushNotifications.requestPermissions();
      if (permission.receive === "granted") await PushNotifications.register();
    };
    void setup().catch(error => console.error("Push setup failed", error));
    return () => { active = false; handles.forEach(handle => void handle.remove()); };
  }, [user?.id, add, navigate]);
  // Tapping one of our tray notifications opens its page.
  useEffect(() => onTrayNotificationOpened((link) => navigate({ href: link })), [navigate]);
  useEffect(() => { const token = localStorage.getItem(TOKEN_KEY); if (token && user?.id) void registerToken(token, user.id).catch(console.warn); }, [user?.id]);
  return null;
}