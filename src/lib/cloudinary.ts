/**
 * ============================================================
 * CLOUDINARY MEDIA STORAGE & SUPABASE INTEGRATION UTILITY
 *
 * Provides:
 * 1. Fast media upload to Cloudinary (Images, Videos, PDFs, Documents)
 * 2. Automatic URL optimization (f_auto, q_auto, responsive transformations)
 * 3. Seamless connection with Supabase database records
 *
 * Required env vars (all VITE_ prefix so Vite exposes them to the browser):
 *   VITE_CLOUDINARY_CLOUD_NAME   — your Cloudinary cloud name (used for display URLs)
 *
 * Uploads are signed by the server (/api/cloudinary-sign, admin only) for the
 * default "ml_default" preset, so no unsigned preset is needed.
 *
 * NOTE: CLOUDINARY_API_SECRET must NEVER be VITE_-prefixed — it is server-side only.
 * ============================================================
 */

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
export const isCloudinaryConfigured = Boolean(CLOUD_NAME);

type SignedUpload = { cloudName: string; apiKey: string; signature: string; params: Record<string, string> };

export interface CloudinaryUploadOptions {
  folder?: string;
  resourceType?: "image" | "video" | "raw" | "auto";
  tags?: string[];
  transformation?: string;
}

export interface CloudinaryUploadResponse {
  url: string;
  secure_url: string;
  public_id: string;
  format: string;
  width?: number;
  height?: number;
  bytes?: number;
  resource_type: string;
  duration?: number;
}

/**
 * Upload a file directly to Cloudinary.
 * Works with File objects, Blobs, or Data URLs.
 */
export async function uploadToCloudinary(
  file: File | Blob | string,
  options: CloudinaryUploadOptions = {}
): Promise<CloudinaryUploadResponse> {
  const { adminApiRequest } = await import("@/lib/adminPush");
  const signed = (await adminApiRequest("/api/cloudinary-sign", {
    folder: options.folder || "",
    tags: options.tags?.join(",") || "",
    transformation: options.transformation || "",
  })) as SignedUpload;

  const resourceType = options.resourceType || "auto";
  const endpoint = `https://api.cloudinary.com/v1_1/${signed.cloudName}/${resourceType}/upload`;

  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", signed.apiKey);
  formData.append("signature", signed.signature);
  for (const [key, value] of Object.entries(signed.params)) formData.append(key, value);

  const response = await fetch(endpoint, { method: "POST", body: formData });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const msg = errorData?.error?.message || `Cloudinary upload failed (${response.status})`;
    throw new Error(msg);
  }

  return response.json() as Promise<CloudinaryUploadResponse>;
}

/**
 * Generates an optimized Cloudinary URL for images or videos.
 * Adds auto format (f_auto), auto quality (q_auto), and optional resizing.
 * If the URL is not a Cloudinary URL, returns the original URL.
 */
export function getOptimizedMediaUrl(
  url: string | undefined | null,
  options: {
    width?: number;
    height?: number;
    crop?: "fill" | "fit" | "scale" | "limit" | "thumb";
    quality?: string | number;
    format?: string;
  } = {}
): string {
  if (!url) return "";

  // If not a Cloudinary URL, return as-is
  if (!url.includes("res.cloudinary.com")) {
    return url;
  }

  try {
    const { width, height, crop = "fill", quality = "auto", format = "auto" } = options;
    const transformParts: string[] = [`f_${format}`, `q_${quality}`];

    if (width) transformParts.push(`w_${width}`);
    if (height) transformParts.push(`h_${height}`);
    if (width || height) transformParts.push(`c_${crop}`);

    const transformationStr = transformParts.join(",");

    // Insert transformations before /v1/ or upload/ in the Cloudinary URL
    if (url.includes("/upload/")) {
      return url.replace("/upload/", `/upload/${transformationStr}/`);
    }

    return url;
  } catch {
    return url;
  }
}

/**
 * Helper to upload media and return a clean URL ready to store in Supabase
 */
export async function uploadMediaForSupabase(
  file: File | Blob,
  folder: string = "ceewala_app"
): Promise<string> {
  const isVideo = file.type.startsWith("video/");
  const isPdf = file.type === "application/pdf";
  // PDFs go to Supabase Storage (Cloudinary free plan blocks PDF delivery).
  if (isPdf) {
    const { uploadPdfToStorage } = await import("@/lib/pdfUpload");
    return uploadPdfToStorage(file);
  }
  const resourceType = isVideo ? "video" : isPdf ? "raw" : "image";

  const result = await uploadToCloudinary(file, {
    folder,
    resourceType,
  });

  return result.secure_url;
}



