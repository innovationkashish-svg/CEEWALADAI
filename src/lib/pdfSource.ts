/**
 * Turns whatever the admin attached to a note (Cloudinary URL, Google Drive share link,
 * plain PDF link or a data: URL) into the actual PDF bytes, so the app can show it in its
 * own viewer and keep it for offline use.
 */

/** Google Drive "…/file/d/<id>/view" and "open?id=<id>" links → direct download that allows CORS. */
export function resolvePdfUrl(url: string): string {
  const value = url.trim();
  if (!value || value.startsWith("data:") || value.startsWith("blob:")) return value;
  try {
    const u = new URL(value);
    if (/(^|\.)drive\.google\.com$/.test(u.hostname) || u.hostname === "docs.google.com") {
      const id = u.pathname.match(/\/d\/([A-Za-z0-9_-]{10,})/)?.[1] || u.searchParams.get("id");
      if (id) return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`;
    }
  } catch {}
  return value;
}

export class PdfFetchError extends Error {}

/** Downloads the PDF with progress (0..1, or -1 when the size is unknown). */
export async function fetchPdfBlob(url: string, onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<Blob> {
  const source = resolvePdfUrl(url);
  if (!source) throw new PdfFetchError("No PDF attached");

  let response: Response;
  try {
    response = await fetch(source, { signal, cache: "no-store" });
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new PdfFetchError(navigator.onLine ? "Could not reach the PDF. Check the link or try again." : "You're offline. Downloaded PDFs are in Downloads.");
  }
  if (!response.ok) throw new PdfFetchError(`PDF could not be loaded (error ${response.status}).`);

  const total = Number(response.headers.get("content-length") || 0);
  let blob: Blob;
  if (!response.body || !onProgress) {
    blob = await response.blob();
  } else {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onProgress(total ? Math.min(received / total, 1) : -1);
    }
    blob = new Blob(chunks as BlobPart[], { type: "application/pdf" });
  }

  // Make sure it really is a PDF (Drive sometimes returns an HTML warning page instead).
  const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
  if (String.fromCharCode(...head) !== "%PDF-") {
    throw new PdfFetchError("This link doesn't give a PDF file. If it's on Google Drive, set sharing to \"Anyone with the link\".");
  }
  return blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
}

export const formatBytes = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
