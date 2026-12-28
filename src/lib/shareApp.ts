import { Capacitor } from "@capacitor/core";

/** The app's Play Store page (Android package id from android/app/build.gradle). */
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.ceewaladai.app";

export const SHARE_TITLE = "CEE Wala Dai";
export const SHARE_TEXT = "CEE को तयारी एउटै एपमा — CEE Wala Dai डाउनलोड गर्नुहोस्:";
/** Message + link, for apps that take a single text field (WhatsApp, Viber, copy). */
export const SHARE_MESSAGE = `${SHARE_TEXT} ${PLAY_STORE_URL}`;

const isCancel = (err: unknown) => err instanceof Error && /cancel|abort/i.test(`${err.name} ${err.message}`);

/**
 * Open the device's own share sheet (Android app: system sheet; browser: Web Share).
 * "done" = it opened (shared or closed by the user); "unavailable" = no share sheet here,
 * e.g. an older app build without the share plugin, or a desktop browser.
 */
export async function openSystemShare(): Promise<"done" | "unavailable"> {
  try {
    if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Share")) {
      const { Share } = await import("@capacitor/share");
      await Share.share({ title: SHARE_TITLE, text: SHARE_TEXT, url: PLAY_STORE_URL, dialogTitle: "Share CEE Wala Dai" });
      return "done";
    }
    if (!Capacitor.isNativePlatform() && typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url: PLAY_STORE_URL });
      return "done";
    }
  } catch (err) {
    if (isCancel(err)) return "done";
  }
  return "unavailable";
}

/**
 * Where the app can be shared directly, when there's no system share sheet.
 * `phoneOnly` links open an installed app by its own scheme, which does nothing on a computer.
 */
export const SHARE_TARGETS = [
  { id: "whatsapp", label: "WhatsApp", color: "#25D366", phoneOnly: false, url: () => `https://wa.me/?text=${encodeURIComponent(SHARE_MESSAGE)}` },
  { id: "messenger", label: "Messenger", color: "#0084FF", phoneOnly: true, url: () => `fb-messenger://share/?link=${encodeURIComponent(PLAY_STORE_URL)}` },
  { id: "facebook", label: "Facebook", color: "#1877F2", phoneOnly: false, url: () => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(PLAY_STORE_URL)}` },
  { id: "telegram", label: "Telegram", color: "#229ED9", phoneOnly: false, url: () => `https://t.me/share/url?url=${encodeURIComponent(PLAY_STORE_URL)}&text=${encodeURIComponent(SHARE_TEXT)}` },
  { id: "viber", label: "Viber", color: "#7360F2", phoneOnly: true, url: () => `viber://forward?text=${encodeURIComponent(SHARE_MESSAGE)}` },
] as const;

export function isPhone() {
  return Capacitor.isNativePlatform() || (typeof navigator !== "undefined" && /android|iphone|ipad|ipod/i.test(navigator.userAgent));
}
export type ShareTargetId = (typeof SHARE_TARGETS)[number]["id"];

/**
 * Open a share link in the matching app. In the Android app, leaving the page hands the link
 * to Android, which opens WhatsApp/Messenger/etc. (or the browser if the app isn't installed).
 */
export function openShareTarget(url: string) {
  if (Capacitor.isNativePlatform() || !/^https?:/i.test(url)) window.location.href = url;
  else window.open(url, "_blank", "noopener");
}

export async function copyShareLink(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(SHARE_MESSAGE);
    return true;
  } catch {
    return false;
  }
}
