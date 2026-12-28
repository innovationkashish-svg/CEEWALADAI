/** Community feed client: posts, likes, comments, photo upload. */
import { apiUrl } from "@/lib/apiClient";
import { deviceId } from "@/lib/deviceId";

export interface CommunityAuthor { name: string; avatar: string | null; isAdmin: boolean; isAnonymous: boolean; isMe: boolean }
export interface CommunityComment { id: string; body: string; createdAt: string; author: CommunityAuthor }
export interface CommunityPost {
  id: string;
  body: string;
  imageUrl: string | null;
  createdAt: string;
  hidden: boolean;
  likes: number;
  liked: boolean;
  commentCount: number;
  adminReplied: boolean;
  author: CommunityAuthor;
  comments: CommunityComment[];
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), { cache: "no-store", ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.success === false) throw new Error(data?.message || `Something went wrong (error ${response.status})`);
  return data as T;
}

const post = <T,>(path: string, userId: string, body: Record<string, unknown>) =>
  call<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, deviceId: deviceId(), ...body }) });

export async function fetchFeed(userId: string, before?: string) {
  const params = new URLSearchParams({ userId, deviceId: deviceId() });
  if (before) params.set("before", before);
  return call<{ posts: CommunityPost[]; hasMore: boolean }>(`/api/community-posts?${params}`);
}

export const createPost = (userId: string, input: { body: string; imageUrl?: string | null; anonymous: boolean }) =>
  post("/api/community-posts", userId, input);
export const toggleLike = (userId: string, postId: string) =>
  post<{ liked: boolean; likes: number }>("/api/community-like", userId, { postId });
export const addComment = (userId: string, postId: string, body: string, anonymous: boolean) =>
  post("/api/community-comments", userId, { postId, body, anonymous });
export const deleteMine = (userId: string, target: { postId?: string; commentId?: string }) =>
  post("/api/community-delete", userId, target);

/** Shrink big phone photos before upload (max 1600px, JPEG). */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 900_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85));
}

/** Upload a photo for a post (signed by the server for logged-in students). */
export async function uploadCommunityImage(userId: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo.");
  if (file.size > 15 * 1024 * 1024) throw new Error("Photo is too large (max 15 MB).");
  const signed = await post<{ cloudName: string; apiKey: string; signature: string; params: Record<string, string> }>("/api/community-upload-sign", userId, {});
  const form = new FormData();
  form.append("file", await shrink(file));
  form.append("api_key", signed.apiKey);
  form.append("signature", signed.signature);
  for (const [k, v] of Object.entries(signed.params)) form.append(k, v);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`, { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.secure_url) throw new Error(data?.error?.message || "Photo upload failed. Please try again.");
  return String(data.secure_url);
}

export function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Upload a profile photo (signed by the server for the logged-in student), cropped square to 512px. */
export async function uploadProfilePhoto(userId: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) throw new Error("Please choose a photo.");
  if (file.size > 20 * 1024 * 1024) throw new Error("Photo is too large (max 20 MB).");
  const signed = await post<{ cloudName: string; apiKey: string; signature: string; params: Record<string, string> }>("/api/profile-upload-sign", userId, {});
  const form = new FormData();
  form.append("file", await squareAvatar(file));
  form.append("api_key", signed.apiKey);
  form.append("signature", signed.signature);
  for (const [k, v] of Object.entries(signed.params)) form.append(k, v);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`, { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.secure_url) throw new Error(data?.error?.message || "Photo upload failed. Please try again.");
  return String(data.secure_url);
}

/** Centre-crop to a 512×512 JPEG so camera photos upload fast and look right in the round avatar. */
async function squareAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions).catch(() => null);
  if (!bitmap) return file;
  const side = Math.min(bitmap.width, bitmap.height);
  const size = Math.min(512, side);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.88));
}
