import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

/** "1.0.10" is newer than "1.0.9". Missing parts count as 0. */
export function isNewer(candidate: string, current: string): boolean {
  const parts = (s: string) => s.split(".").map((n) => parseInt(n, 10) || 0);
  const a = parts(candidate);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return false;
}

/** Version of the installed Android app; "" on the website, which always runs the latest version. */
export function useInstalledVersion(): string {
  const [version, setVersion] = useState("");
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    import("@capacitor/app").then(({ App }) => App.getInfo()).then((info) => { if (active) setVersion(info.version); }).catch(() => {});
    return () => { active = false; };
  }, []);
  return version;
}

/** Opens a link in the phone's browser, which can download and install an APK. */
export function openOutside(url: string) {
  const bridge = (window as Window & { Android?: { openExternalUrl?: (url: string) => void } }).Android;
  if (bridge?.openExternalUrl) bridge.openExternalUrl(url);
  else window.open(url, "_blank", "noopener");
}
