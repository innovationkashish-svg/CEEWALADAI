import { Capacitor } from "@capacitor/core";

export async function openExternal(url: string) {
  const normalizedUrl = String(url || "").trim();
  if (!normalizedUrl) return;

  const android = (window as typeof window & { Android?: { openExternalUrl?: (value: string) => void } }).Android;
  if (Capacitor.getPlatform() === "android" && android?.openExternalUrl) {
    android.openExternalUrl(normalizedUrl);
    return;
  }

  if (Capacitor.isNativePlatform()) {
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: normalizedUrl });
      return;
    } catch (error) {
      console.warn("Native external link failed", error);
    }
  }

  window.open(normalizedUrl, "_blank", "noopener,noreferrer");
}
