/** Community feed client: posts, likes, comments, photo upload. */
import { apiUrl } from "@/lib/apiClient";
import { deviceId } from "@/lib/deviceId";
import { uploadImage, type UploadLink } from "@/lib/uploads";

export interface CommunityAuthor { name: string; avatar: string | null; isAdmin: boolean; isAnonymous: boolean; isMe: boolean }
export interface CommunityComment { id: string; body: string; createdAt: string; author: CommunityAuthor }
export const REPORT_REASONS = {
  spam: "Spam or scam",
  abuse: "Bullying, hate or threats",
  sexual: "Sexual content",
  violence: "Violence or self-harm",
  false: "False exam news",
  privacy: "Someone's private information",
  other: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
export interface BlockedStudent { id: string; name: string; createdAt: string }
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
  return call<{ posts: CommunityPost[]; hasMore: boolean; termsAccepted: boolean }>(`/api/community-posts?${params}`);
}

export const createPost = (userId: string, input: { body: string; imageUrl?: string | null; anonymous: boolean }) =>
  post("/api/community-posts", userId, input);
export const toggleLike = (userId: string, postId: string) =>
  post<{ liked: boolean; likes: number }>("/api/community-like", userId, { postId });
export const addComment = (userId: string, postId: string, body: string, anonymous: boolean) =>
  post("/api/community-comments", userId, { postId, body, anonymous });
export const acceptCommunityRules = (userId: string) => post("/api/community-terms", userId, {});
type Target = { postId?: string; commentId?: string };
export const reportContent = (userId: string, { postId, commentId }: Target, reason: ReportReason, details: string) =>
  post("/api/community-report", userId, { postId, commentId, reason, details });
export const blockAuthor = (userId: string, { postId, commentId }: Target) => post("/api/community-block", userId, { postId, commentId });
export const fetchBlocks = (userId: string) => post<{ blocks: BlockedStudent[] }>("/api/community-blocks", userId, {});
export const unblock = (userId: string, id: string) => post("/api/community-unblock", userId, { id });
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
  return uploadImage(await shrink(file), (contentType) => post<UploadLink>("/api/community-upload-sign", userId, { contentType }));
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
  return uploadImage(await squareAvatar(file), (contentType) => post<UploadLink>("/api/profile-upload-sign", userId, { contentType }));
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
