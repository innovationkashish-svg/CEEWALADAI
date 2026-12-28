import { adminApiRequest } from "@/lib/adminPush";

/**
 * Uploads a PDF to Supabase Storage (bucket "notes-pdfs") through a one-time link from the
 * admin-only API, and returns its public URL. Cloudinary's free plan blocks PDF delivery,
 * so PDFs live here instead.
 */
export async function uploadPdfToStorage(file: File | Blob, onProgress?: (fraction: number) => void): Promise<string> {
  if (file.size > 50 * 1024 * 1024) throw new Error("PDF is larger than 50 MB");
  const fileName = file instanceof File ? file.name : "notes.pdf";
  const { uploadUrl, publicUrl } = (await adminApiRequest("/api/pdf-upload-url", { fileName, size: file.size })) as { uploadUrl: string; publicUrl: string };

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", "application/pdf");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`PDF upload failed (${xhr.status}): ${xhr.responseText.slice(0, 120)}`)));
    xhr.onerror = () => reject(new Error("PDF upload failed — check your internet connection"));
    xhr.send(file);
  });
  return publicUrl;
}
