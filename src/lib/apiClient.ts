/** Empty on the website (same address). The Android app needs VITE_API_BASE_URL set at build time. */
function apiBaseUrl(): string {
  return String(import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${apiBaseUrl()}${normalizedPath}`;
}

export async function readApiJson<T extends Record<string, unknown>>(response: Response): Promise<T> {
  const rawBody = await response.text();
  const contentType = response.headers.get("content-type") || "";

  if (!rawBody.trim()) {
    throw new Error(response.ok ? "Server returned an empty response" : `Server request failed (${response.status})`);
  }

  try {
    return JSON.parse(rawBody) as T;
  } catch {
    const isHtml = contentType.includes("text/html") || /^\s*</.test(rawBody);
    throw new Error(
      isHtml
        ? "The server is temporarily unavailable. Please try again shortly."
        : `Server returned an invalid response (${response.status})`,
    );
  }
}
