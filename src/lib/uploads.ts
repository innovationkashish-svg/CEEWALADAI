/**
 * Photo uploads. The server hands out a one-time link to Supabase Storage (bucket "images") and the
 * phone or browser sends the file straight there, so the storage key never leaves the server.
 */
import { adminApiRequest } from "@/lib/adminPush";

export interface UploadLink { uploadUrl: string; publicUrl: string }

/** Same list as the "images" bucket accepts. */
const TYPES: Record<string, true> = { "image/jpeg": true, "image/png": true, "image/webp": true, "image/gif": true, "image/svg+xml": true };
const MAX_BYTES = 10 * 1024 * 1024;

export async function putFile(uploadUrl: string, file: Blob, type: string, onProgress?: (fraction: number) => void): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}): ${xhr.responseText.slice(0, 120)}`)));
    xhr.onerror = () => reject(new Error("Upload failed. Check your internet connection."));
    xhr.send(file);
  });
}

/** Sends one photo using a link from `getLink`, and returns its public address. */
export async function uploadImage(photo: Blob, getLink: (contentType: string) => Promise<UploadLink>): Promise<string> {
  if (!TYPES[photo.type]) throw new Error("This photo type isn't supported. Please choose a JPG or PNG.");
  if (photo.size > MAX_BYTES) throw new Error("Photo is larger than 10 MB.");
  const { uploadUrl, publicUrl } = await getLink(photo.type);
  await putFile(uploadUrl, photo, photo.type);
  return publicUrl;
}

/** Admin photos: splash screen, announcements and pictures inside quiz questions. */
export async function uploadAdminImage(source: Blob | string, folder: "community" | "splash" | "quiz"): Promise<string> {
  const photo = typeof source === "string" ? dataUrlToBlob(source) : source;
  return uploadImage(photo, (contentType) => adminApiRequest("/api/image-upload-url", { folder, contentType }) as Promise<UploadLink>);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]+)([^,]*),([\s\S]*)$/.exec(dataUrl);
  if (!match) throw new Error("This picture is damaged.");
  const [, type, flags, body] = match;
  const binary = flags.includes("base64") ? atob(body) : unescape(body);
  return new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))], { type: type === "image/jpg" ? "image/jpeg" : type });
}
