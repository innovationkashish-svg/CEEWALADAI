import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

// Shows a notification in the Android notification tray (status bar) while the app is running.
// Firebase push covers the app-closed case; this covers realtime broadcasts and foreground pushes,
// which Android does not show in the tray on its own.

interface RichNotificationPlugin {
  show(options: { id: number; title: string; body: string; imageUrl?: string; link?: string }): Promise<void>;
  consumeLaunchLink(): Promise<{ link?: string | null }>;
  addListener(event: "notificationOpened", cb: (data: { link?: string }) => void): Promise<PluginListenerHandle>;
}
// Native builder (CEE Wala Dai logo, brand colour, big image). Only in app builds that include it.
const RichNotification = registerPlugin<RichNotificationPlugin>("RichNotification");

const CHANNEL_ID = "cee-wala-dai-alerts";
const SHOWN_KEY = "ceewala_tray_shown_ids";
export const PUSH_TOKEN_KEY = "ceewala-push-token";
/** True when Firebase delivers to this phone, so the app must not show the same announcement again. */
export const pushReachesThisPhone = () => Capacitor.isPluginAvailable("PushNotifications") && Boolean(localStorage.getItem(PUSH_TOKEN_KEY));
let channelReady: Promise<void> | null = null;

function alreadyShown(id: string): boolean {
  try {
    const ids: string[] = JSON.parse(localStorage.getItem(SHOWN_KEY) || "[]");
    if (ids.includes(id)) return true;
    localStorage.setItem(SHOWN_KEY, JSON.stringify([id, ...ids].slice(0, 100)));
  } catch {}
  return false;
}

function numericId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(hash) % 2_000_000_000 || 1;
}

function ensureChannel() {
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL_ID, name: "CEE Wala Dai Alerts", description: "New tests, papers and updates",
    importance: 5, visibility: 1, vibration: true, lights: true, lightColor: "#6D28D9",
  }).catch(() => {});
  return channelReady;
}

export async function showTrayNotification(n: { id: string; title: string; body: string; link?: string; imageUrl?: string }) {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("LocalNotifications")) return;
  if (alreadyShown(n.id)) return;
  try {
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display === "prompt" || perm.display === "prompt-with-rationale") perm = await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") return;
    const imageUrl = n.imageUrl && /^https:\/\//i.test(n.imageUrl) ? n.imageUrl : undefined;

    if (Capacitor.isPluginAvailable("RichNotification")) {
      await RichNotification.show({ id: numericId(n.id), title: n.title, body: n.body, imageUrl, link: n.link || "/" });
      return;
    }
    // Older app builds: plain notification.
    await ensureChannel();
    await LocalNotifications.schedule({
      notifications: [{ id: numericId(n.id), title: n.title, body: n.body, largeBody: n.body, channelId: CHANNEL_ID, smallIcon: "ic_stat_cee", iconColor: "#6D28D9", extra: { link: n.link || "/" } }],
    });
  } catch (error) {
    console.warn("Tray notification failed", error);
  }
}

/** Calls `open(link)` when the user taps one of our notifications (cold start or while running). */
export function onTrayNotificationOpened(open: (link: string) => void): () => void {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("RichNotification")) return () => {};
  const go = (link?: string | null) => { if (link && link.startsWith("/")) open(link); };
  void RichNotification.consumeLaunchLink().then((r) => go(r.link)).catch(() => {});
  const handle = RichNotification.addListener("notificationOpened", (d) => go(d.link));
  return () => { void handle.then((h) => h.remove()); };
}
