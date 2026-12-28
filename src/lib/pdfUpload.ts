import { adminApiRequest } from "@/lib/adminPush";
import { putFile } from "@/lib/uploads";

/**
 * Uploads a PDF to Supabase Storage (bucket "notes-pdfs") through a one-time link from the
 * admin-only API, and returns its public URL.
 */
export async function uploadPdfToStorage(file: File | Blob, onProgress?: (fraction: number) => void): Promise<string> {
  if (file.size > 50 * 1024 * 1024) throw new Error("PDF is larger than 50 MB");
  const fileName = file instanceof File ? file.name : "notes.pdf";
  const { uploadUrl, publicUrl } = (await adminApiRequest("/api/pdf-upload-url", { fileName, size: file.size })) as { uploadUrl: string; publicUrl: string };

  await putFile(uploadUrl, file, "application/pdf", onProgress);
  return publicUrl;
}
