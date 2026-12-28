const DEVICE_KEY = "ceewala_device_id";

/** Stable id for this device. The server ties each account to one phone and one browser. */
export function deviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    // Android app: the phone's own id survives a reinstall, so the student isn't locked out.
    let native = "";
    try { native = (window as Window & { Android?: { getStableDeviceId?: () => string } }).Android?.getStableDeviceId?.() || ""; } catch { /* browser */ }
    const created = native || (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `device_${Date.now()}_${Math.random().toString(36).slice(2)}`);
    localStorage.setItem(DEVICE_KEY, created);
    return created;
  } catch {
    return "";
  }
}

export const deviceLabel = () =>
  typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent) ? "Android device" : "Web browser";
