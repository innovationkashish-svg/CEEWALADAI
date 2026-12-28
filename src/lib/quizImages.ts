/**
 * Base64 images inside imported quiz questions are uploaded to Cloudinary before saving, and each
 * ![w=..](data:image/...) token is rewritten to ![w=..](https://res.cloudinary.com/...) at the same spot.
 * This keeps the quiz bank small (it is sent to every student) and well under the server's text limits.
 */
import { uploadToCloudinary } from "@/lib/cloudinary";

type WithText = { q: string; options: string[]; explanation: string };

const DATA_IMAGE = /!\[([^\]]*)\]\(\s*(data:image\/[^)\s]+)\s*\)/g;

const dataImagesIn = (text: string) => [...String(text || "").matchAll(DATA_IMAGE)].map((m) => m[2]);

/** Number of distinct base64 images still inside the questions. */
export function countDataImages(questions: WithText[]): number {
  const set = new Set<string>();
  for (const q of questions) for (const t of [q.q, q.explanation, ...q.options]) dataImagesIn(t).forEach((d) => set.add(d));
  return set.size;
}

/** True when any text still carries a base64 image (it must be uploaded before saving). */
export const hasDataImage = (text: string) => /!\[[^\]]*\]\(\s*data:image\//.test(String(text || ""));

/** Upload every base64 image and return the questions with Cloudinary links in their place. */
export async function uploadQuizImages<T extends WithText>(
  questions: T[],
  onProgress?: (done: number, total: number) => void,
): Promise<T[]> {
  const unique = [...new Set(questions.flatMap((q) => [q.q, q.explanation, ...q.options].flatMap(dataImagesIn)))];
  if (!unique.length) return questions;

  const urls = new Map<string, string>();
  let done = 0;
  onProgress?.(0, unique.length);
  const queue = [...unique];
  const worker = async () => {
    for (let data = queue.shift(); data; data = queue.shift()) {
      let lastError: unknown;
      for (let attempt = 0; attempt < 2 && !urls.has(data); attempt++) {
        try {
          const res = await uploadToCloudinary(data, { folder: "quiz-images", resourceType: "image", tags: ["quiz"] });
          urls.set(data, res.secure_url || res.url);
        } catch (error) {
          lastError = error;
        }
      }
      if (!urls.has(data)) {
        throw new Error(`Image upload failed: ${lastError instanceof Error ? lastError.message : "unknown error"}`);
      }
      onProgress?.(++done, unique.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, unique.length) }, worker));

  const swap = (text: string) => String(text || "").replace(DATA_IMAGE, (_, alt: string, data: string) => `![${alt}](${urls.get(data) ?? data})`);
  return questions.map((q) => ({ ...q, q: swap(q.q), explanation: swap(q.explanation), options: q.options.map(swap) }));
}
