const CHECK_INTERVAL_MS = 120_000;

function assetFingerprint(html: string) {
  return Array.from(html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g))
    .map((match) => match[1])
    .sort()
    .join("|");
}

function currentFingerprint() {
  return Array.from(document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src],link[href]"))
    .map((element) => element instanceof HTMLScriptElement ? element.getAttribute("src") : element.getAttribute("href"))
    .filter((value): value is string => Boolean(value?.includes("/assets/")))
    .sort()
    .join("|");
}

export function enableInstantAppUpdates() {
  if (typeof window === "undefined" || import.meta.env.DEV) return () => {};
  let checking = false;
  let stopped = false;
  const loadedFingerprint = currentFingerprint();

  const check = async () => {
    if (checking || stopped || !navigator.onLine) return;
    checking = true;
    try {
      const response = await fetch(`/?__ceewala_update_check=${Date.now()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!response.ok) return;
      const remoteFingerprint = assetFingerprint(await response.text());
      if (remoteFingerprint && loadedFingerprint && remoteFingerprint !== loadedFingerprint) {
        const url = new URL(window.location.href);
        url.searchParams.set("__app_updated", String(Date.now()));
        window.location.replace(url.toString());
      }
    } catch {
      // Offline or a deployment is still propagating; the next check will retry.
    } finally {
      checking = false;
    }
  };

  const onVisible = () => { if (document.visibilityState === "visible") void check(); };
  const timer = window.setInterval(() => void check(), CHECK_INTERVAL_MS);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", check);
  window.setTimeout(() => void check(), 2_500);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", check);
  };
}
