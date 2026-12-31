import express from "express";
import nodemailer, { type Transporter } from "nodemailer";
import { createHash, createHmac, createSign, randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from "crypto";
import type { Request, Response, NextFunction } from "express";
import type { RowDataPacket } from "./db.js";
import { execute, initDatabase, queryOne, queryRows } from "./db.js";
import { authorizeUrl, challengeOf, fetchProfile, isChallenge, isSocialProvider, readState, SOCIAL_PROVIDERS, socialProviderReady, type SocialProfile } from "./social-auth.js";

const env = (name: string) => process.env[name]?.trim() || "";

/** Supabase project address. The pooler's user name carries the project id, so it needs no setting of its own. */
const supabaseProjectUrl = () => {
  const set = env("SUPABASE_URL") || env("VITE_SUPABASE_URL");
  if (set) return set.replace(/\/+$/, "");
  try {
    const db = new URL(env("SUPABASE_DB_URL") || env("DATABASE_URL"));
    const id = /^postgres\.([a-z0-9]+)$/.exec(decodeURIComponent(db.username))?.[1]
      ?? /^db\.([a-z0-9]+)\.supabase\.co$/.exec(db.hostname)?.[1];
    return id ? `https://${id}.supabase.co` : "";
  } catch { return ""; }
};
/** The admin panel's only account. Its password is checked here and never ships in the app. */
const ADMIN_USERNAME = "ceeadmin";
const ADMIN_PASSWORD = env("ADMIN_PASSWORD");
const MIN_ADMIN_PASSWORD = 8;
/** Signs admin and student sessions. Changing it signs everyone out. */
const AUTH_SECRET = env("AUTH_SECRET");
const SMTP_USER = env("SMTP_USER");
const SMTP_PASS = env("SMTP_PASS");
const SMTP_FROM_EMAIL = env("SMTP_FROM_EMAIL") || SMTP_USER;
const EMAIL_LOGO_URL = env("EMAIL_LOGO_URL");
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PASSWORD_PREFIX = "scrypt";
const NOTIFICATION_CHANNEL = "cee-wala-dai-alerts";
// The sound in android/app/src/main/res/raw, without its extension (Android 7; newer phones use the channel's sound).
const NOTIFICATION_SOUND = "cee_alert";
/** Phones pushed to at once, and when to stop so the reply still beats the 30-second function limit. */
const PUSH_PARALLEL = 50;
const PUSH_DEADLINE_MS = 20_000;

type DbUser = RowDataPacket & {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  avatar_url?: string;
  status?: string;
  device_id?: string;
  device_label?: string;
  device_bound_at?: Date | string | null;
  web_device_id?: string;
  web_device_label?: string;
  community_terms_at?: Date | string | null;
  last_login?: Date | string | null;
  created_at?: Date | string;
};
type DbPushToken = RowDataPacket & { token: string; user_id?: string };
type DbAuthOtp = RowDataPacket & { id: string; otp_hash: string; expires_at: Date | string; attempts: number };

const asyncHandler = (handler: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => Promise.resolve(handler(req, res, next)).catch(next);

const createId = (prefix: string) => `${prefix}${Date.now()}${randomUUID().replace(/-/g, "").slice(0, 8)}`;

const isValidStudentName = (value: string) => /^[A-Za-z][A-Za-z\s.'-]*$/.test(value.trim());
const normalizeEmail = (value: string) => value.trim().toLowerCase();
const normalizePhoneNumber = (value: string) => value.replace(/\D/g, "");
const normalizeDeviceId = (value: unknown) => String(value || "").trim().slice(0, 160);
const normalizeDeviceLabel = (value: unknown) => String(value || "Student mobile").trim().slice(0, 240);
const toBase64Url = (value: string) => Buffer.from(value).toString("base64url");
const fromBase64Url = (value: string) => Buffer.from(value, "base64url").toString("utf8");
const hashValue = (value: string) => createHash("sha256").update(value).digest("hex");
const hashPassword = (password: string) => {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${PASSWORD_PREFIX}:${salt}:${hash}`;
};
const safeEqual = (left: string, right: string) => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
};
const verifyPassword = (password: string, storedPassword: string) => {
  const [prefix, salt, expectedHash] = storedPassword.split(":");
  if (prefix !== PASSWORD_PREFIX || !salt || !expectedHash) return false;
  return safeEqual(scryptSync(password, salt, 64).toString("hex"), expectedHash);
};

const createOtpCode = () => String(randomInt(100000, 1000000));
const createTemporaryPassword = () => `CEE${randomBytes(5).toString("hex").toUpperCase()}`;

type EmailTemplate = { heading: string; code: string; message: string };
let smtpTransporter: Transporter | null = null;
const getSmtpTransporter = () => {
  if (!SMTP_USER || !SMTP_PASS) throw new Error("Email is not configured. Set SMTP_USER and SMTP_PASS.");
  smtpTransporter ??= nodemailer.createTransport({
    host: env("SMTP_HOST") || "smtp.gmail.com",
    port: Number(env("SMTP_PORT") || 465),
    secure: (env("SMTP_SECURE") || "true").toLowerCase() !== "false",
    pool: true, maxConnections: 3, maxMessages: 100,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return smtpTransporter;
};
const escapeEmailHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
const emailHtml = ({ heading, code, message }: EmailTemplate) => `<!doctype html><html><body style="margin:0;background:#F8F7FC;font-family:Arial,sans-serif;color:#12303A">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="padding:22px 28px;background:#6D28D9;color:#fff;font-size:19px;font-weight:700">${EMAIL_LOGO_URL ? `<img src="${escapeEmailHtml(EMAIL_LOGO_URL)}" width="36" height="36" alt="" style="vertical-align:middle;border-radius:9px;margin-right:10px">` : ""}CEE Wala Dai</td></tr>
<tr><td style="padding:28px"><h1 style="margin:0 0 10px;font-size:22px">${escapeEmailHtml(heading)}</h1>
<p style="margin:0;color:#48616A;font-size:15px;line-height:1.6">${escapeEmailHtml(message)}</p>
<div style="margin:22px 0 0;padding:16px;border-radius:12px;background:#E8F1F3;color:#6D28D9;text-align:center;font-size:28px;font-weight:700;letter-spacing:.14em">${escapeEmailHtml(code)}</div>
<p style="margin:18px 0 0;color:#6B828A;font-size:13px">If you didn't ask for this, you can ignore this email.</p></td></tr>
</table></td></tr></table></body></html>`;

/** Mail could not be sent (bad SMTP login, Gmail limit, network). Answered as 503 by the error handler. */
class EmailDeliveryError extends Error {}

const sendEmail = async (to: string, subject: string, text: string, template: EmailTemplate) => {
  try {
    await getSmtpTransporter().sendMail({ from: `"CEE Wala Dai" <${SMTP_FROM_EMAIL}>`, to, subject, text, html: emailHtml(template) });
  } catch (error) {
    // Keep SMTP details in the server log only; students get a plain message.
    console.error("Email delivery failed", error);
    throw new EmailDeliveryError("We couldn't send the email right now. Please try again in a few minutes.");
  }
};
const saveOtp = (email: string, otp: string) => execute(
  "INSERT INTO auth_otps (id, email, purpose, otp_hash, expires_at) VALUES (?, ?, 'password-reset', ?, ?)",
  [createId("otp"), email, hashValue(otp), new Date(Date.now() + 10 * 60 * 1000)],
);

/** Mail can arrive late, so any of the last few unexpired codes works; using one ends them all. */
const verifyOtp = async (email: string, otp: string) => {
  const records = await queryRows<DbAuthOtp>(
    "SELECT * FROM auth_otps WHERE email = ? AND purpose = 'password-reset' AND used_at IS NULL ORDER BY created_at DESC, id DESC LIMIT 5",
    [email],
  );
  if (!records.length) {
    return { ok: false, status: 400, message: "OTP not found. Please request a new OTP." } as const;
  }
  const now = Date.now();
  const submittedHash = hashValue(String(otp || "").trim());
  const activeRecords = records.filter((record) =>
    new Date(record.expires_at).getTime() > now
    && Number(record.attempts || 0) < 5
  );
  if (!activeRecords.length) {
    return { ok: false, status: 400, message: "OTP expired. Please request a new OTP." } as const;
  }
  const record = activeRecords.find((candidate) => safeEqual(String(candidate.otp_hash || ""), submittedHash));
  if (!record) {
    await execute("UPDATE auth_otps SET attempts = COALESCE(attempts, 0) + 1 WHERE id = ?", [activeRecords[0].id]);
    return { ok: false, status: 401, message: "Incorrect OTP. Check the latest verification emails and try again." } as const;
  }
  await execute(
    "UPDATE auth_otps SET used_at = CURRENT_TIMESTAMP WHERE email = ? AND purpose = 'password-reset' AND used_at IS NULL",
    [email],
  );
  return { ok: true, record } as const;
};

const getFirebaseServiceAccount = () => {
  const rawValue = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "";
  if (!rawValue.trim()) {
    return null;
  }

  try {
    const decoded = rawValue.trim().startsWith("{")
      ? rawValue
      : Buffer.from(rawValue.trim(), "base64").toString("utf8");
    const account = JSON.parse(decoded) as { project_id?: string; client_email?: string; private_key?: string };
    if (!account.project_id || !account.client_email || !account.private_key) {
      return null;
    }
    return account as { project_id: string; client_email: string; private_key: string };
  } catch {
    return null;
  }
};

let firebaseTokenCache: { token: string; expiresAt: number } | null = null;

const getFirebaseAccessToken = async () => {
  if (firebaseTokenCache && firebaseTokenCache.expiresAt > Date.now() + 60_000) {
    return firebaseTokenCache.token;
  }

  const serviceAccount = getFirebaseServiceAccount();
  if (!serviceAccount) {
    return "";
  }

  const now = Math.floor(Date.now() / 1000);
  const encodedHeader = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const encodedClaims = toBase64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const signingInput = `${encodedHeader}.${encodedClaims}`;
  const signature = createSign("RSA-SHA256")
    .update(signingInput)
    .sign(serviceAccount.private_key.replace(/\\n/g, "\n"), "base64url");

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(6000),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${signingInput}.${signature}`,
    }),
  });
  const data = await response.json() as { access_token?: string; expires_in?: number; error_description?: string };
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || "Unable to authorize Firebase Cloud Messaging.");
  }

  firebaseTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
  return data.access_token;
};

const sendFirebasePushToToken = async (
  token: string,
  notification: { title: string; body: string; image?: string; data?: Record<string, string> },
) => {
  const serviceAccount = getFirebaseServiceAccount();

  if (!serviceAccount) return;
  const accessToken = await getFirebaseAccessToken();
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`, {
    method: "POST",
    signal: AbortSignal.timeout(6000),
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: {
        token,
        notification: {
          title: notification.title,
          body: notification.body,
          ...(notification.image ? { image: notification.image } : {}),
        },
        data: { ...(notification.data || {}), ...(notification.image ? { imageUrl: notification.image } : {}) },
        android: {
          priority: "HIGH",
          notification: {
            channel_id: NOTIFICATION_CHANNEL,
            sound: NOTIFICATION_SOUND,
            icon: "ic_stat_cee",
            color: "#6D28D9",
            ...(notification.image ? { image: notification.image } : {}),
          },
        },
      },
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof (data as Record<string, unknown>)?.error === "object" ? JSON.stringify((data as Record<string, unknown>).error) : String((data as Record<string, unknown>)?.error || "FCM send failed"));
  }
};

const hasFirebasePushCredentials = () => Boolean(getFirebaseServiceAccount());

/** Requests from the Android app's WebView carry "; wv)" in the User-Agent; everything else is a web browser. */
const isAppRequest = (req?: Request) => /;\s*wv\)/i.test(String(req?.headers?.["user-agent"] || ""));
/** True when this device is one of the account's two allowed devices (its phone app or its web browser). */
const isUsersDevice = (user: Partial<DbUser>, deviceId: string) => {
  const id = normalizeDeviceId(deviceId);
  if (!id) return false;
  return id === normalizeDeviceId(user.device_id) || id === normalizeDeviceId(user.web_device_id);
};
/**
 * Each account may be used on ONE phone (the app) and ONE web browser.
 * device_id = the phone slot, web_device_id = the browser slot. A third device is refused.
 */
const verifyAndBindUserDevice = async (user: DbUser, deviceId: string, deviceLabel: string, req?: Request) => {
  const normalizedDeviceId = normalizeDeviceId(deviceId);
  const normalizedDeviceLabel = normalizeDeviceLabel(deviceLabel);
  if (!normalizedDeviceId) {
    return {
      ok: false,
      status: 400,
      message: "Device verification failed. Please update the app and login again.",
    };
  }
  if (isUsersDevice(user, normalizedDeviceId)) return { ok: true, status: 200, message: "Device verified" };

  const fromApp = isAppRequest(req);
  const appDevice = normalizeDeviceId(user.device_id);

  if (fromApp) {
    if (appDevice) {
      return {
        ok: false,
        status: 403,
        message: "This student ID is already active on another mobile. Message us to reset it.",
        deviceLocked: true,
      };
    }
    await execute(
      "UPDATE users SET device_id = ?, device_label = ?, device_bound_at = CURRENT_TIMESTAMP WHERE id = ?",
      [normalizedDeviceId, normalizedDeviceLabel, user.id],
    );
    user.device_id = normalizedDeviceId;
    user.device_label = normalizedDeviceLabel;
    user.device_bound_at = new Date();
    return { ok: true, status: 200, message: "Device verified" };
  }

  if (normalizeDeviceId(user.web_device_id)) {
    return {
      ok: false,
      status: 403,
      message: "This student ID is already signed in on another web browser. Message us to reset it.",
      deviceLocked: true,
    };
  }
  await execute(
    "UPDATE users SET web_device_id = ?, web_device_label = ?, web_device_bound_at = CURRENT_TIMESTAMP WHERE id = ?",
    [normalizedDeviceId, normalizedDeviceLabel, user.id],
  );
  user.web_device_id = normalizedDeviceId;
  user.web_device_label = normalizedDeviceLabel;
  return { ok: true, status: 200, message: "Device verified" };
};

// ---- Attempt limits -----------------------------------------------------------------------------
// Counted in the database, because Vercel runs several copies of this server and restarts them often.
// Phones on one mobile network or in one classroom share an internet address, so limits per address are
// generous for students; the strict ones are per account.
const MINUTES = 60;
type Limit = { key: string; max: number; seconds: number };

/** Where the request came from. Vercel sets x-real-ip itself, so a visitor can't fake it there. */
const clientAddress = (req: Request) => {
  const address = (process.env.VERCEL && String(req.headers["x-real-ip"] || "").trim()) || req.socket.remoteAddress || "unknown";
  // One home or phone gets a whole block of IPv6 addresses, so the block counts as one.
  return address.includes(":") && !address.includes(".") ? address.split(":").slice(0, 4).join(":") : address;
};
const limit = (name: string, who: string, max: number, minutes: number): Limit =>
  ({ key: createHmac("sha256", `rate-limit:${AUTH_SECRET}`).update(`${name}:${who}`).digest("base64url"), max, seconds: minutes * MINUTES });

/** Counts one try against each limit. Answers 429 and returns false when any is used up. */
const withinLimits = async (res: Response, limits: Limit[], message: string) => {
  if (randomInt(100) === 0) await execute("DELETE FROM rate_limits WHERE reset_at < NOW()");
  let allowed = true;
  for (const { key, max, seconds } of limits) {
    const row = await queryOne(
      `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, NOW() + ?::int * INTERVAL '1 second')
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN rate_limits.reset_at < NOW() THEN 1 ELSE rate_limits.count + 1 END,
         reset_at = CASE WHEN rate_limits.reset_at < NOW() THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
       RETURNING count`,
      [key, seconds],
    );
    if (Number(row?.count || 0) > max) allowed = false;
  }
  if (!allowed) res.status(429).json({ success: false, message });
  return allowed;
};
/** The try was a real sign-in, so it doesn't count. */
const giveBack = (limits: Limit[]) =>
  execute("UPDATE rate_limits SET count = GREATEST(count - 1, 0) WHERE key = ANY(?::text[])", [limits.map((item) => item.key)]);
const TRY_LATER = "Too many attempts. Please wait 15 minutes and try again.";

/** Short, or only digits, or only letters. */
const isWeakPassword = (value: string) => value.length < 12 || /^\d+$/.test(value) || /^[a-z]+$/i.test(value);

const signAdminPayload = (encodedPayload: string) =>
  createHmac("sha256", `admin-session:${AUTH_SECRET}`).update(encodedPayload).digest("base64url");

const createAdminToken = () => {
  const encodedPayload = toBase64Url(JSON.stringify({ username: ADMIN_USERNAME, exp: Date.now() + ADMIN_SESSION_TTL_MS, nonce: randomUUID() }));
  return `${encodedPayload}.${signAdminPayload(encodedPayload)}`;
};

const isAdminToken = (token: string) => {
  if (!AUTH_SECRET || !token) return false;
  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature || !safeEqual(signature, signAdminPayload(encodedPayload))) return false;
  try {
    const payload = JSON.parse(fromBase64Url(encodedPayload)) as { username?: string; exp?: number };
    return payload.username === ADMIN_USERNAME && Number(payload.exp || 0) > Date.now();
  } catch {
    return false;
  }
};

// ---- Student sessions -------------------------------------------------------------------------
// Login, Google sign-in and signup return a signed token. Student routes that act for a userId
// only accept it when the token belongs to that same user (see requireStudentForClaimedUser).
// The token stops working when the password changes, the account is blocked or deleted,
// or the account is moved to another device.
const STUDENT_SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const STUDENT_TOKEN_PREFIX = "st1";

type StudentTokenPayload = { sub: string; did: string; pv: string; exp: number };

const signStudentPayload = (encodedPayload: string) =>
  createHmac("sha256", `student-session:${AUTH_SECRET}`).update(encodedPayload).digest("base64url");

/** Short fingerprint of the stored password hash, so a password change ends older sessions. */
const passwordStamp = (user: Partial<DbUser>) =>
  createHash("sha256").update(String(user.password || "")).digest("base64url").slice(0, 16);

const createStudentToken = (user: Partial<DbUser> & { id: string }, deviceId: string) => {
  if (!AUTH_SECRET) throw new Error("Student sessions are not configured. Set AUTH_SECRET.");
  const payload: StudentTokenPayload = {
    sub: String(user.id),
    did: normalizeDeviceId(deviceId),
    pv: passwordStamp(user),
    exp: Date.now() + STUDENT_SESSION_TTL_MS,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  return `${STUDENT_TOKEN_PREFIX}.${encodedPayload}.${signStudentPayload(encodedPayload)}`;
};

const readStudentToken = (token: string): StudentTokenPayload | null => {
  if (!AUTH_SECRET || !token) return null;
  const [prefix, encodedPayload, signature] = token.split(".");
  if (prefix !== STUDENT_TOKEN_PREFIX || !encodedPayload || !signature) return null;
  if (!safeEqual(signature, signStudentPayload(encodedPayload))) return null;
  try {
    const payload = JSON.parse(fromBase64Url(encodedPayload)) as Partial<StudentTokenPayload>;
    if (!payload.sub || !payload.exp || payload.exp < Date.now()) return null;
    return { sub: String(payload.sub), did: String(payload.did || ""), pv: String(payload.pv || ""), exp: payload.exp };
  } catch {
    return null;
  }
};

/** The signed-in student for this request, or null when the token is missing, forged, expired or stale. */
const authenticateStudent = async (req: Request) => {
  const header = req.headers.authorization || "";
  const payload = readStudentToken(header.startsWith("Bearer ") ? header.slice(7).trim() : "");
  if (!payload) return null;
  const user = await queryOne<DbUser>("SELECT * FROM users WHERE id = ?", [payload.sub]);
  if (!user || String(user.status || "active").toLowerCase() === "blocked") return null;
  if (!safeEqual(payload.pv, passwordStamp(user))) return null;
  const hasBoundDevice = Boolean(normalizeDeviceId(user.device_id) || normalizeDeviceId(user.web_device_id));
  if (hasBoundDevice && payload.did && !isUsersDevice(user, payload.did)) return null;
  return user;
};

// Routes that act for the student named in the request (mirrored in src/lib/studentAuth.ts). Without a
// userId they keep their public behaviour; with one, the caller must hold that student's token.
const STUDENT_ROUTES = new Set([
  "/api/session-user", "/api/register-push-token", "/api/cee-attempt", "/api/cee-leaderboard",
  "/api/community-posts", "/api/community-upload-sign", "/api/community-like", "/api/community-comments",
  "/api/community-delete", "/api/updateProfile", "/api/profile-upload-sign",
  "/api/delete-account", "/api/community-report", "/api/community-block", "/api/community-blocks",
  "/api/community-unblock", "/api/community-terms",
]);

const requireStudentForClaimedUser = (req: Request, res: Response, next: NextFunction) => {
  if (!STUDENT_ROUTES.has(req.path)) { next(); return; }
  const claimedId = String(
    req.body?.userId || req.query?.userId || (req.path === "/api/updateProfile" ? req.body?.id : "") || "",
  ).trim();
  if (!claimedId) { next(); return; }
  authenticateStudent(req)
    .then((student) => {
      if (!student) {
        res.status(401).json({ success: false, sessionExpired: true, message: "Your session has expired. Please sign in again." });
        return;
      }
      if (String(student.id) !== claimedId) {
        res.status(403).json({ success: false, message: "You can only do this for your own account." });
        return;
      }
      res.locals.student = student;
      next();
    })
    .catch(next);
};
/** Only the signed-in admin may use the route. */
const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization || "";
  if (!isAdminToken(header.startsWith("Bearer ") ? header.slice(7).trim() : "")) {
    res.status(401).json({ success: false, message: "Admin authentication required" });
    return;
  }
  next();
};

const normalizeUser = (user: DbUser) => ({
  id: String(user.id),
  name: String(user.name || ""),
  email: String(user.email || ""),
  phone: String(user.phone || ""),
  avatarUrl: String(user.avatar_url || ""),
  status: String(user.status || "active"),
  deviceId: String(user.device_id || ""),
  webDeviceId: String(user.web_device_id || ""),
  createdAt: user.created_at ? new Date(user.created_at).toISOString() : "",
  lastLogin: user.last_login ? new Date(user.last_login).toISOString() : "",
});

class StorageError extends Error {
  constructor(message: string, readonly notSetUp = false) { super(message); }
}
const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };

/** One-time link so the browser uploads straight to Supabase Storage; the secret key stays on the server. */
const signStorageUpload = async (bucket: "notes-pdfs" | "images" | "app-releases", path: string) => {
  const url = supabaseProjectUrl();
  const key = env("SUPABASE_SERVICE_ROLE_KEY") || env("SUPABASE_SECRET_KEY");
  if (!url || !key) throw new StorageError("File storage is not set up yet. Add SUPABASE_SERVICE_ROLE_KEY to the server settings, then redeploy.", true);
  const response = await fetch(`${url}/storage/v1/object/upload/sign/${bucket}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
    body: "{}",
  });
  const data = await response.json().catch(() => ({})) as { url?: string; message?: string };
  if (!response.ok || !data.url) {
    console.error("Storage refused the upload link", response.status, data.message);
    throw new StorageError(`Storage refused the upload: ${data.message || `error ${response.status}`}`);
  }
  return { success: true, uploadUrl: `${url}/storage/v1${data.url}`, publicUrl: `${url}/storage/v1/object/public/${bucket}/${path}` };
};
const imagePath = (folder: string, contentType: unknown) => {
  const type = String(contentType || "");
  return Object.hasOwn(IMAGE_TYPES, type) ? `${folder}/${Date.now()}-${randomUUID()}.${IMAGE_TYPES[type]}` : "";
};

/** Removes students' photo files that nothing points to any more. The rows using them must be gone already. */
const deletePhotos = async (urls: unknown[]) => {
  const base = supabaseProjectUrl();
  const key = env("SUPABASE_SERVICE_ROLE_KEY") || env("SUPABASE_SECRET_KEY");
  if (!base || !key) return;
  const prefix = `${base}/storage/v1/object/public/images/`;
  const ours = [...new Set(urls.map((url) => String(url || "")))]
    .filter((url) => url.startsWith(prefix) && /^(community|profiles)\/[\w.-]+$/.test(url.slice(prefix.length)));
  if (!ours.length) return;
  // Someone could save another student's photo address as their own, so a photo still in use is kept.
  const used = await queryRows(
    "SELECT avatar_url AS url FROM users WHERE avatar_url = ANY(?::text[]) UNION SELECT image_url FROM community_posts WHERE image_url = ANY(?::text[])",
    [ours, ours],
  );
  const inUse = new Set(used.map((row) => String(row.url)));
  const paths = ours.filter((url) => !inUse.has(url)).map((url) => url.slice(prefix.length));
  if (!paths.length) return;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(`${base}/storage/v1/object/images`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: paths }),
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) return;
      throw new Error(`error ${response.status}`);
    } catch (error) {
      if (attempt === 2) console.error("Photo files left in storage:", paths.join(", "), error instanceof Error ? error.message : error);
    }
  }
};

/** Deletes a student and everything about them. Results, posts, comments, likes, reports, blocks and
 * social sign-ins go with the users row (ON DELETE CASCADE). */
const deleteStudent = async (userId: string) => {
  const photos = await queryRows("SELECT image_url AS url FROM community_posts WHERE user_id = ? AND image_url IS NOT NULL", [userId]);
  const user = await queryOne<DbUser>("SELECT * FROM users WHERE id = ?", [userId]);
  if (!user) return false;
  const devices = [user.device_id, user.web_device_id].filter(Boolean);
  await execute("DELETE FROM push_tokens WHERE user_id = ? OR (device_id <> '' AND device_id = ANY(?::text[]))", [userId, devices]);
  if (user.email) await execute("DELETE FROM auth_otps WHERE email = ?", [user.email]);
  await execute("DELETE FROM users WHERE id = ?", [userId]);
  await deletePhotos([user.avatar_url, ...photos.map((row) => row.url)]);
  return true;
};

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  (allowed as readonly string[]).includes(String(value)) ? (String(value) as T) : fallback;
const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
const asObject = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {});

/** The student making the request, when the account is active and the device is one of theirs. */
const verifyStudentDevice = async (userId: string, deviceId: string) => {
  if (!userId) return null;
  const user = await queryOne<DbUser>("SELECT id, status, device_id, web_device_id, community_terms_at FROM users WHERE id = ?", [userId]);
  if (!user || user.status === "blocked") return null;
  if ((user.device_id || user.web_device_id) && !isUsersDevice(user, deviceId)) return null;
  return user;
};

export const createApiApp = async () => {
  await initDatabase();

  const app = express();
  app.disable("x-powered-by");

  // Allowed browser/app origins. The Android APK's WebView uses capacitor://localhost.
  // SITE_URL overrides the default Vercel address when the site moves to a custom domain.
  const allowedOrigins = new Set([
    (env("SITE_URL") || "https://ceewaladai.vercel.app").replace(/\/+$/, ""),
    "capacitor://localhost",   // Capacitor Android WebView
    "https://localhost",       // Capacitor iOS / local HTTPS dev
    "http://localhost:5173",   // Vite dev server
    "http://localhost:3002",   // Express dev server
  ]);

  app.use((req, res, next) => {
    const origin = String(req.headers.origin || "");
    if (allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Cache-Control");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    const scriptSrc = process.env.NODE_ENV === "production" ? "script-src 'self'" : "script-src 'self' 'unsafe-inline'";
    res.setHeader("Content-Security-Policy", `default-src 'self'; img-src 'self' data: https:; media-src 'self' https:; ${scriptSrc}; style-src 'self' 'unsafe-inline'; connect-src 'self' https: ws:; frame-src https://www.youtube.com https://youtube.com https://www.youtube-nocookie.com https://youtube-nocookie.com https://youtu.be; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`);
    next();
  });
  // Photos and PDFs go straight to storage; the biggest request here is a test with 300 questions.
  app.use(express.json({ limit: "4mb" }));
  app.use(requireStudentForClaimedUser);

  app.get("/api/health", asyncHandler(async (_req, res) => {
    await queryOne("SELECT 1 AS ok");
    res.json({ success: true, database: "connected" });
  }));

  // ── Accounts ──────────────────────────────────────────────────
  app.post("/api/admin/login", asyncHandler(async (req, res) => {
    if (!AUTH_SECRET || ADMIN_PASSWORD.length < MIN_ADMIN_PASSWORD) {
      res.status(503).json({ success: false, message: `Set AUTH_SECRET and an ADMIN_PASSWORD of at least ${MIN_ADMIN_PASSWORD} characters on the server first.` });
      return;
    }
    const limits = [limit("admin", clientAddress(req), 10, 15)];
    if (!(await withinLimits(res, limits, TRY_LATER))) return;
    if (text(req.body?.username, 60) !== ADMIN_USERNAME || !safeEqual(String(req.body?.password || ""), ADMIN_PASSWORD)) {
      res.status(401).json({ success: false, message: "Invalid admin credentials" });
      return;
    }
    await giveBack(limits);
    res.json({ success: true, session: { role: "admin", username: ADMIN_USERNAME, token: createAdminToken(), weakPassword: isWeakPassword(ADMIN_PASSWORD) } });
  }));

  // Simple signup: name, email and password create the account straight away (no OTP email).
  app.post("/api/signup", asyncHandler(async (req, res) => {
    if (!(await withinLimits(res, [limit("signup", clientAddress(req), 60, 60)], "Too many new accounts from this network. Please try again in an hour."))) return;
    const { name, email, phone, password, deviceId, deviceLabel } = req.body || {};
    const trimmedName = String(name || "").trim().replace(/\s+/g, " ").slice(0, 120);
    const normalizedEmail = normalizeEmail(String(email || ""));
    const normalizedPhone = normalizePhoneNumber(String(phone || "")).slice(0, 15);
    const normalizedDeviceId = normalizeDeviceId(deviceId);

    if (!trimmedName || !normalizedEmail || !password) {
      res.status(400).json({ success: false, message: "Name, email and password are required" });
      return;
    }
    if (!isValidStudentName(trimmedName)) {
      res.status(400).json({ success: false, message: "Name must contain letters only" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ success: false, message: "Enter a valid email address" });
      return;
    }
    if (normalizedPhone && normalizedPhone.length < 10) {
      res.status(400).json({ success: false, message: "Phone number must be 10 digits" });
      return;
    }
    if (String(password).length < 6 || String(password).length > 72) {
      res.status(400).json({ success: false, message: "Password must be between 6 and 72 characters" });
      return;
    }
    if (!normalizedDeviceId) {
      res.status(400).json({ success: false, message: "Device verification failed. Please update the app and try again." });
      return;
    }

    const existing = await queryOne<DbUser>(
      "SELECT id, email, phone FROM users WHERE LOWER(email) = LOWER(?) OR (? <> '' AND phone = ?) LIMIT 1",
      [normalizedEmail, normalizedPhone, normalizedPhone],
    );
    if (existing) {
      const sameEmail = String(existing.email || "").toLowerCase() === normalizedEmail;
      res.status(409).json({ success: false, message: sameEmail ? "This email is already registered. Please sign in." : "This phone number is already registered." });
      return;
    }

    const id = createId("u");
    const inserted = await execute(
      "INSERT INTO users (id, name, email, phone, password) VALUES (?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING RETURNING id",
      [id, trimmedName, normalizedEmail, normalizedPhone, hashPassword(String(password))],
    );
    if (!inserted.rowCount) {
      res.status(409).json({ success: false, message: "This email is already registered. Please sign in." });
      return;
    }
    const user = await queryOne<DbUser>("SELECT * FROM users WHERE id = ?", [id]);
    if (!user) { res.status(500).json({ success: false, message: "Could not create your account. Please try again." }); return; }
    await verifyAndBindUserDevice(user, normalizedDeviceId, String(deviceLabel || ""), req);
    await execute("UPDATE users SET last_login = NOW() WHERE id = ?", [user.id]);
    res.status(201).json({ success: true, message: "Account created", user: normalizeUser(user), token: createStudentToken(user, normalizedDeviceId) });
  }));

  app.post("/api/request-password-reset-otp", asyncHandler(async (req, res) => {
    const normalizedEmail = normalizeEmail(String(req.body?.email || ""));
    if (!normalizedEmail) {
      res.status(400).json({ success: false, message: "Email is required" });
      return;
    }
    const limits = [limit("reset-mail", normalizedEmail, 3, 15), limit("reset-mail-from", clientAddress(req), 30, 15)];
    if (!(await withinLimits(res, limits, "You've asked for several codes already. Please wait 15 minutes and try again."))) return;
    const user = await queryOne<DbUser>("SELECT * FROM users WHERE email = ?", [normalizedEmail]);
    if (!user) {
      res.status(404).json({ success: false, message: "Email is not registered" });
      return;
    }

    const otp = createOtpCode();
    await saveOtp(normalizedEmail, otp);
    await sendEmail(
      normalizedEmail,
      "CEE Wala Dai password reset OTP",
      `Your CEE Wala Dai password reset OTP is ${otp}. It expires in 10 minutes.`,
      { heading: "Reset your password", code: otp, message: "We received a request to reset your CEE Wala Dai password. Use this secure code to continue." },
    );
    res.json({ success: true, message: "Password reset OTP sent to your email" });
  }));

  app.post("/api/verify-password-reset-otp", asyncHandler(async (req, res) => {
    const normalizedEmail = normalizeEmail(String(req.body?.email || ""));
    const otp = String(req.body?.otp || "").trim();
    if (!normalizedEmail || !otp) {
      res.status(400).json({ success: false, message: "Email and OTP are required" });
      return;
    }

    const limits = [limit("reset-code", normalizedEmail, 10, 15), limit("reset-code-from", clientAddress(req), 100, 15)];
    if (!(await withinLimits(res, limits, TRY_LATER))) return;
    const verification = await verifyOtp(normalizedEmail, otp);
    if (!verification.ok) {
      res.status(verification.status).json({ success: false, message: verification.message });
      return;
    }

    const user = await queryOne<DbUser>("SELECT * FROM users WHERE email = ?", [normalizedEmail]);
    if (!user) {
      res.status(404).json({ success: false, message: "Email is not registered" });
      return;
    }

    const temporaryPassword = createTemporaryPassword();
    await execute("UPDATE users SET password = ? WHERE id = ?", [hashPassword(temporaryPassword), user.id]);
    await sendEmail(
      normalizedEmail,
      "CEE Wala Dai temporary password",
      `Your CEE Wala Dai temporary password is ${temporaryPassword}. Login with this password and change it from your profile.`,
      { heading: "Your temporary password", code: temporaryPassword, message: "Your password reset is complete. Sign in with this temporary password, then change it from your profile." },
    );
    res.json({ success: true, message: "A temporary password has been sent to your email" });
  }));

  app.post("/api/login", asyncHandler(async (req, res) => {
    const { email, identifier, password, deviceId, deviceLabel } = req.body || {};
    const loginIdentifier = String(identifier || email || "").trim();
    if (!loginIdentifier || !password) {
      res.status(400).json({ success: false, message: "Email or phone and password are required" });
      return;
    }

    const normalizedEmail = normalizeEmail(loginIdentifier);
    const normalizedPhone = normalizePhoneNumber(loginIdentifier);
    const from = clientAddress(req);
    const user = await queryOne<DbUser>(
      "SELECT * FROM users WHERE email = ? OR (? <> '' AND phone = ?) ORDER BY (email = ?) DESC LIMIT 1",
      [normalizedEmail, normalizedPhone, normalizedPhone, normalizedEmail],
    );
    // Per account from one place (a guesser there can't lock the student out elsewhere), per account overall, per place.
    const account = user ? String(user.id) : normalizedEmail;
    const limits = [limit("login", `${account}|${from}`, 10, 15), limit("login-account", account, 60, 15), limit("login-from", from, 200, 15)];
    if (!(await withinLimits(res, limits, TRY_LATER))) return;
    if (!user || !verifyPassword(String(password), String(user.password || ""))) {
      res.status(401).json({ success: false, message: "Invalid credentials" });
      return;
    }

    await giveBack(limits);

    if (String(user.status || "active") === "blocked") {
      res.status(403).json({ success: false, message: "Your account is blocked. Contact CEE Wala Dai." });
      return;
    }

    const deviceCheck = await verifyAndBindUserDevice(user, String(deviceId || ""), String(deviceLabel || ""), req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ success: false, message: deviceCheck.message, deviceLocked: deviceCheck.deviceLocked });
      return;
    }

    await execute("UPDATE users SET last_login = NOW() WHERE id = ?", [user.id]).catch(() => undefined);
    const freshUser = (await queryOne<DbUser>("SELECT * FROM users WHERE id = ?", [user.id])) || user;
    res.json({ success: true, user: normalizeUser(freshUser), token: createStudentToken(freshUser, String(deviceId || "")) });
  }));

  // ── Google, Facebook and TikTok sign-in (see lib/social-auth.ts) ──
  /** The site's public address. Providers only accept the one registered with them. */
  const siteUrl = (req: Request) => {
    const set = env("SITE_URL").replace(/\/+$/, "");
    if (set) return set;
    const host = String(req.headers.host || "");
    return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? `http://${host}` : "https://ceewaladai.vercel.app";
  };
  /** Back to the sign-in page. An app sign-in lands there too, in the phone's browser, and hops to the app. */
  const backToLogin = (res: Response, inApp: boolean, result: Record<string, string>) => {
    res.setHeader("Cache-Control", "no-store");
    res.redirect(302, `/login?${new URLSearchParams({ ...result, ...(inApp ? { social_app: "1" } : {}) })}`);
  };

  app.get("/api/social-providers", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, providers: SOCIAL_PROVIDERS.filter(socialProviderReady) });
  });

  app.get("/api/social-start", (req, res) => {
    const provider = req.query.provider;
    const challenge = String(req.query.challenge || "");
    const inApp = req.query.app === "1";
    if (!isSocialProvider(provider) || !isChallenge(challenge)) { backToLogin(res, inApp, { social_error: "failed" }); return; }
    if (!socialProviderReady(provider)) { backToLogin(res, inApp, { social_error: "not_ready" }); return; }
    res.setHeader("Cache-Control", "no-store");
    res.redirect(302, authorizeUrl({ provider, challenge, inApp }, siteUrl(req)));
  });

  app.get("/api/social-callback", asyncHandler(async (req, res) => {
    const rawState = String(req.query.state || "");
    const state = readState(rawState);
    if (!state) { backToLogin(res, false, { social_error: "expired" }); return; }
    const code = String(req.query.code || "");
    if (!code) {
      const reason = String(req.query.error || "");
      if (reason !== "access_denied") console.error(`${state.provider} sign-in refused:`, reason.slice(0, 100), String(req.query.error_description || "").slice(0, 300));
      backToLogin(res, state.inApp, { social_error: reason === "access_denied" ? "cancelled" : "failed" });
      return;
    }
    try {
      const profile = await fetchProfile(state.provider, code, rawState, siteUrl(req));
      const ticket = randomBytes(32).toString("base64url");
      await execute("DELETE FROM social_tickets WHERE created_at < NOW() - INTERVAL '10 minutes'");
      await execute(
        "INSERT INTO social_tickets (ticket_hash, challenge, profile) VALUES (?, ?, ?)",
        [hashValue(ticket), state.challenge, JSON.stringify(profile)],
      );
      backToLogin(res, state.inApp, { social_ticket: ticket });
    } catch (error) {
      console.error(`${state.provider} sign-in failed:`, error instanceof Error ? error.message : error);
      backToLogin(res, state.inApp, { social_error: "failed" });
    }
  }));

  /** The student this social account belongs to; makes the account on first use. */
  const findOrCreateSocialUser = async (profile: SocialProfile) => {
    const linked = await queryOne<DbUser>(
      "SELECT u.* FROM social_accounts s JOIN users u ON u.id = s.user_id WHERE s.provider = ? AND s.provider_user_id = ?",
      [profile.provider, profile.id],
    );
    if (linked) return { user: linked, created: false };

    const email = normalizeEmail(profile.email).slice(0, 254);
    const sameEmail = email ? await queryOne<DbUser>("SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1", [email]) : null;
    // Joining an existing account needs an address the provider vouches for, or anyone could claim it.
    if (sameEmail && !profile.emailVerified) return { user: null, created: false };

    let user = sameEmail;
    if (!user) {
      const name = profile.name.replace(/\s+/g, " ").trim().slice(0, 80) || email.split("@")[0] || "Student";
      user = await queryOne<DbUser>(
        "INSERT INTO users (id, name, email, phone, password, avatar_url) VALUES (?, ?, ?, '', ?, ?) RETURNING *",
        [createId("u"), name, email || null, hashPassword(randomBytes(32).toString("base64url")), profile.picture.slice(0, 1000)],
      );
    }
    if (!user) throw new Error("Could not create the student account");
    await execute(
      "INSERT INTO social_accounts (provider, provider_user_id, user_id) VALUES (?, ?, ?) ON CONFLICT (provider, provider_user_id) DO NOTHING",
      [profile.provider, profile.id, user.id],
    );
    return { user, created: !sameEmail };
  };

  app.post("/api/social-finish", asyncHandler(async (req, res) => {
    const ticket = String(req.body?.ticket || "");
    const secret = String(req.body?.secret || "");
    // The ticket is deleted as it is read, so it works once, and only for the device holding the secret.
    const row = isChallenge(ticket) && secret.length >= 32 && secret.length <= 128 ? await queryOne(
      "DELETE FROM social_tickets WHERE ticket_hash = ? AND challenge = ? AND created_at > NOW() - INTERVAL '10 minutes' RETURNING profile",
      [hashValue(ticket), challengeOf(secret)],
    ) : null;
    if (!row) { res.status(401).json({ success: false, message: "This sign-in has expired. Please try again." }); return; }

    const profile = JSON.parse(String(row.profile)) as SocialProfile;
    const { user, created } = await findOrCreateSocialUser(profile);
    if (!user) {
      res.status(409).json({ success: false, message: "You already have an account with this email. Sign in the way you did before." });
      return;
    }
    if (String(user.status || "active").toLowerCase() === "blocked") {
      res.status(403).json({ success: false, message: "Your account is blocked. Contact CEE Wala Dai." });
      return;
    }
    const deviceId = String(req.body?.deviceId || "");
    const deviceCheck = await verifyAndBindUserDevice(user, deviceId, String(req.body?.deviceLabel || ""), req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({ success: false, message: deviceCheck.message, deviceLocked: deviceCheck.deviceLocked });
      return;
    }
    await execute("UPDATE users SET last_login = NOW() WHERE id = ?", [user.id]).catch(() => undefined);
    res.json({ success: true, created, user: normalizeUser(user), token: createStudentToken(user, deviceId) });
  }));

  app.get("/api/session-user", asyncHandler(async (req, res) => {
    const userId = String(req.query.userId || "").trim();
    const deviceId = String(req.query.deviceId || "");
    const deviceLabel = String(req.query.deviceLabel || "");
    if (!userId) {
      res.status(400).json({ success: false, message: "User id is required" });
      return;
    }

    const user = await queryOne<DbUser>("SELECT * FROM users WHERE id = ?", [userId]);
    if (!user) {
      res.status(404).json({ success: false, deleted: true, message: "User not found" });
      return;
    }

    if (String(user.status || "active").toLowerCase() === "blocked") {
      res.status(403).json({ success: false, blocked: true, message: "Your account is blocked. Contact CEE Wala Dai." });
      return;
    }

    const deviceCheck = await verifyAndBindUserDevice(user, deviceId, deviceLabel, req);
    if (!deviceCheck.ok) {
      res.status(deviceCheck.status).json({
        success: false,
        blocked: deviceCheck.status === 403,
        deviceLocked: deviceCheck.deviceLocked,
        message: deviceCheck.message,
      });
      return;
    }

    res.json({ success: true, user: normalizeUser(user) });
  }));

  app.post("/api/updateProfile", asyncHandler(async (req, res) => {
    const { id, name, avatarUrl, password } = req.body || {};
    const trimmedName = String(name || "").trim();
    const trimmedAvatarUrl = text(avatarUrl, 1000);
    if (!id || !trimmedName) {
      res.status(400).json({ success: false, message: "User id and name are required" });
      return;
    }

    const current = await queryOne<DbUser>("SELECT * FROM users WHERE id = ?", [id]);
    if (!current) {
      res.status(404).json({ success: false, message: "User not found" });
      return;
    }
    // A name that came from Facebook or TikTok may use other letters; it only has to pass when it changes.
    if (trimmedName !== current.name && !isValidStudentName(trimmedName)) {
      res.status(400).json({ success: false, message: "Name must contain letters only" });
      return;
    }

    if (String(current.status || "active").toLowerCase() === "blocked") {
      res.status(403).json({ success: false, blocked: true, message: "Your account is blocked. Contact CEE Wala Dai." });
      return;
    }

    let nextPassword = current.password;
    if (password) {
      const currentPassword = String(req.body?.currentPassword || "");
      if (!(await withinLimits(res, [limit("change-password", String(id), 10, 15)], TRY_LATER))) return;
      if (!currentPassword || !verifyPassword(currentPassword, String(current.password || ""))) {
        res.status(400).json({ success: false, message: "Current password is incorrect" });
        return;
      }
      if (String(password).length < 6 || String(password).length > 72) {
        res.status(400).json({ success: false, message: "Password must be between 6 and 72 characters" });
        return;
      }
      nextPassword = hashPassword(String(password));
    }
    await execute("UPDATE users SET name = ?, avatar_url = ?, password = ? WHERE id = ?", [trimmedName, trimmedAvatarUrl, nextPassword, id]);
    if (current.avatar_url && current.avatar_url !== trimmedAvatarUrl) await deletePhotos([current.avatar_url]);
    const updatedUser = await queryOne<DbUser>("SELECT * FROM users WHERE id = ?", [id]);
    // A new password ends other sessions; hand this device a fresh token so it stays signed in.
    const token = password && updatedUser ? createStudentToken(updatedUser, String(updatedUser.device_id || "")) : undefined;
    res.json({ success: true, message: "Profile updated", user: updatedUser ? normalizeUser(updatedUser) : null, token });
  }));

  // A student deletes their own account. The token check has already matched it to userId.
  app.post("/api/delete-account", asyncHandler(async (req, res) => {
    const student = res.locals.student as DbUser | undefined;
    if (!student) { res.status(401).json({ success: false, message: "Please sign in first." }); return; }
    if (req.body?.confirm !== "DELETE") { res.status(400).json({ success: false, message: "Type DELETE to confirm." }); return; }
    await deleteStudent(String(student.id));
    res.json({ success: true, message: "Your account has been deleted." });
  }));

  // ── Admin: students ──────────────────────────────────────────
  app.post("/api/admin-users", requireAdmin, asyncHandler(async (_req, res) => {
    const users = await queryRows<DbUser>("SELECT * FROM users ORDER BY created_at DESC, id DESC");
    res.json({ success: true, users: users.map(normalizeUser) });
  }));

  const adminUserAction = (sql: string, message: string) => asyncHandler(async (req, res) => {
    const userId = text(req.body?.userId, 128);
    const updated = userId ? await queryOne<DbUser>(`${sql} WHERE id = ? RETURNING *`, [userId]) : null;
    if (!updated) { res.status(404).json({ success: false, message: "Student not found" }); return; }
    res.json({ success: true, message, user: normalizeUser(updated) });
  });
  app.post("/api/blockUser", requireAdmin, adminUserAction("UPDATE users SET status = 'blocked'", "Student blocked"));
  app.post("/api/unblockUser", requireAdmin, adminUserAction("UPDATE users SET status = 'active'", "Student unblocked"));
  app.post("/api/resetStudentDevice", requireAdmin, adminUserAction(
    "UPDATE users SET device_id = '', device_label = '', device_bound_at = NULL, web_device_id = '', web_device_label = '', web_device_bound_at = NULL",
    "Device reset. The next sign-in links the new device.",
  ));

  app.post("/api/deleteUser", requireAdmin, asyncHandler(async (req, res) => {
    if (!(await deleteStudent(text(req.body?.userId, 128)))) { res.status(404).json({ success: false, message: "Student not found" }); return; }
    res.json({ success: true, message: "Account deleted" });
  }));

  // ── Push notifications, uploads and settings ─────────────────
  app.post("/api/register-push-token", asyncHandler(async (req, res) => {
    const token = String(req.body?.token || "").trim();
    const userId = String(req.body?.userId || "").trim();
    const deviceId = normalizeDeviceId(req.body?.deviceId);
    const deviceLabel = normalizeDeviceLabel(req.body?.deviceLabel);
    const platform = String(req.body?.platform || "android").trim().slice(0, 40);

    if (!token) {
      res.status(400).json({ success: false, message: "Push token is required" });
      return;
    }

    const existingUser = userId ? await queryOne<DbUser>("SELECT id FROM users WHERE id = ?", [userId]) : null;
    await execute(
      `INSERT INTO push_tokens (id, token, user_id, device_id, device_label, platform, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (token)
       DO UPDATE SET user_id = EXCLUDED.user_id, device_id = EXCLUDED.device_id, device_label = EXCLUDED.device_label, platform = EXCLUDED.platform, last_seen_at = CURRENT_TIMESTAMP`,
      [createId("pt"), token, existingUser ? userId : null, deviceId, deviceLabel, platform || "android"],
    );

    res.json({ success: true, message: "Push token registered" });
  }));

  app.post("/api/sendPushNotification", requireAdmin, asyncHandler(async (req, res) => {
    const title = String(req.body?.title || "").trim().slice(0, 120);
    const body = String(req.body?.body || "").trim().slice(0, 500);
    const audience = req.body?.audience === "selected" ? "selected" : "all";
    const userIds = (Array.isArray(req.body?.userIds) ? req.body.userIds : []).map((item: unknown) => String(item)).filter(Boolean);
    const screen = String(req.body?.screen || "home").trim().slice(0, 60);
    // The page a tap opens. Only pages inside the app: "/battle", never "//other-site" or a web address.
    const rawLink = String(req.body?.link || "").trim();
    const link = /^\/(?![\/\\])\S*$/.test(rawLink) ? rawLink.slice(0, 300) : "/";
    const rawImageUrl = String(req.body?.imageUrl || "").trim();
    const imageUrl = rawImageUrl.startsWith("https://") && !/\s/.test(rawImageUrl) ? rawImageUrl.slice(0, 1000) : "";

    if (!title || !body) {
      res.status(400).json({ success: false, message: "Notification title and body are required" });
      return;
    }

    if (audience === "selected" && !userIds.length) {
      res.status(400).json({ success: false, message: "Select at least one student" });
      return;
    }

    const requestedNotificationId = String(req.body?.notificationId || "").trim();
    const notificationId = requestedNotificationId && /^[a-zA-Z0-9_-]{1,120}$/.test(requestedNotificationId) ? requestedNotificationId : `push-${Date.now()}`;
    const sentAt = new Date().toISOString();

    let rows: DbPushToken[] = [];
    if (audience === "selected") {
      rows = await queryRows<DbPushToken>(
        "SELECT pt.* FROM push_tokens pt JOIN users u ON u.id = pt.user_id WHERE u.status <> 'blocked' AND pt.user_id = ANY(?::text[]) ORDER BY pt.last_seen_at DESC",
        [userIds],
      );
    } else {
      rows = await queryRows<DbPushToken>(
        "SELECT pt.* FROM push_tokens pt LEFT JOIN users u ON u.id = pt.user_id WHERE COALESCE(u.status, 'active') <> 'blocked' ORDER BY pt.last_seen_at DESC",
      );
    }

    const tokens = Array.from(new Set(rows.map((row) => String(row.token || "").trim()).filter(Boolean)));
    let sent = 0;
    let failed = 0;
    const errors: string[] = [];

    if (hasFirebasePushCredentials()) {
      const deadline = Date.now() + PUSH_DEADLINE_MS;
      const uninstalled: string[] = [];
      const note = (error: unknown) => { if (errors.length < 3) errors.push(error instanceof Error ? error.message : "FCM send failed"); };
      try {
        await getFirebaseAccessToken(); // once, before the phones share it; a wrong key stops here
        let next = 0;
        const worker = async () => {
          while (next < tokens.length && Date.now() < deadline) {
            const token = tokens[next++];
            try {
              await sendFirebasePushToToken(token, { title, body, image: imageUrl || undefined, data: { type: "system", link, notificationId, sentAt } });
              sent += 1;
            } catch (error) {
              if (/UNREGISTERED|registration-token-not-registered|Requested entity was not found/i.test(String(error))) uninstalled.push(token);
              else { failed += 1; note(error); }
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(PUSH_PARALLEL, tokens.length) }, worker));
        if (next < tokens.length) { failed += tokens.length - next; note(new Error(`Ran out of time with ${tokens.length - next} phones left`)); }
      } catch (error) {
        failed = tokens.length;
        note(error);
      }
      if (uninstalled.length) await execute("DELETE FROM push_tokens WHERE token = ANY(?::text[])", [uninstalled]);
    }

    const credentialMissing = !hasFirebasePushCredentials();
    const message = credentialMissing
      ? "Saved for students who have the app open. Set FIREBASE_SERVICE_ACCOUNT_JSON to also reach closed phones."
      : !tokens.length
        ? "Saved, but no phone can receive pushes yet. A phone joins when a student opens the app and allows notifications."
        : `Push notification sent to ${sent} phone${sent === 1 ? "" : "s"}${failed ? `, ${failed} failed (${(errors[0] || "").slice(0, 160)})` : ""}.`;
    await execute(
      `INSERT INTO notification_logs (id, title, body, audience, screen, target_user_ids, total_devices, sent_count, failed_count, credential_missing, errors, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        notificationId,
        title,
        body,
        audience,
        screen,
        JSON.stringify(userIds),
        tokens.length,
        sent,
        failed,
        credentialMissing,
        JSON.stringify(errors),
        new Date(sentAt),
      ],
    );

    res.json({
      success: true,
      message,
      notificationId,
      sentAt,
      audience,
      total: tokens.length,
      sent,
      failed,
      credentialMissing,
      errors,
    });
  }));

  // One-time upload link for a note PDF in Supabase Storage (bucket "notes-pdfs").
  // The browser uploads straight to Supabase, so big PDFs don't pass through this function.
  app.post("/api/pdf-upload-url", requireAdmin, asyncHandler(async (req, res) => {
    const size = Number(req.body?.size || 0);
    if (size > 50 * 1024 * 1024) { res.status(400).json({ success: false, message: "PDF is larger than 50 MB" }); return; }
    const base = String(req.body?.fileName || "notes").replace(/\.pdf$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "notes";
    const path = `notes/${Date.now()}-${randomUUID().slice(0, 8)}-${base}.pdf`;
    res.json(await signStorageUpload("notes-pdfs", path));
  }));

  app.post("/api/apk-upload-url", requireAdmin, asyncHandler(async (req, res) => {
    const version = text(req.body?.version, 20);
    if (!/^\d+(\.\d+)*$/.test(version)) { res.status(400).json({ success: false, message: "The version must look like 1.0.4" }); return; }
    res.json(await signStorageUpload("app-releases", `cee-wala-dai-${version}-${Date.now()}.apk`));
  }));

  app.post("/api/image-upload-url", requireAdmin, asyncHandler(async (req, res) => {
    const path = imagePath(pick(req.body?.folder, ["community", "splash", "quiz"] as const, "community"), req.body?.contentType);
    if (!path) { res.status(400).json({ success: false, message: "Use a JPG, PNG, WebP, GIF or SVG picture" }); return; }
    res.json(await signStorageUpload("images", path));
  }));

  const ADMIN_WRITABLE_SETTINGS = new Set(["app_control", "notification_broadcast", "cee_battle_pool"]);

  // Admin choices every student's app reads (website and Android). Nothing private is stored here.
  app.get("/api/app-settings", asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const rows = await queryRows("SELECT key, value FROM app_settings WHERE key = ANY(?::text[])", [[...ADMIN_WRITABLE_SETTINGS]]);
    const settings: Record<string, unknown> = {};
    for (const row of rows) {
      try { settings[String(row.key)] = JSON.parse(String(row.value)); } catch { /* skip a damaged row */ }
    }
    res.json({ success: true, settings });
  }));

  app.post("/api/app-setting", requireAdmin, asyncHandler(async (req, res) => {
    const key = String(req.body?.key || "");
    const value = req.body?.value;
    if (!ADMIN_WRITABLE_SETTINGS.has(key)) {
      res.status(400).json({ success: false, message: "Unknown setting" });
      return;
    }
    if (typeof value !== "string" || !value.trim()) {
      res.status(400).json({ success: false, message: "Setting value must be a JSON string" });
      return;
    }
    try { JSON.parse(value); } catch {
      res.status(400).json({ success: false, message: "Setting value must be valid JSON" });
      return;
    }
    await execute(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=EXCLUDED.updated_at`,
      [key, value, new Date()],
    );
    res.json({ success: true });
  }));

  // ── Past papers (PDFs) ───────────────────────────────────────
  const toPaper = (row: RowDataPacket) => ({
    id: String(row.id), title: String(row.title), category: String(row.category || ""),
    pageCount: Number(row.page_count || 0), pdfUrl: String(row.pdf_url), status: String(row.status),
  });

  app.get("/api/notes", asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const rows = await queryRows("SELECT * FROM notes WHERE status = 'published' ORDER BY title DESC");
    res.json({ success: true, notes: rows.map(toPaper) });
  }));

  app.post("/api/notes-admin-list", requireAdmin, asyncHandler(async (_req, res) => {
    const rows = await queryRows("SELECT * FROM notes ORDER BY created_at DESC");
    res.json({ success: true, notes: rows.map(toPaper) });
  }));

  app.post("/api/notes-admin", requireAdmin, asyncHandler(async (req, res) => {
    const title = text(req.body?.title, 160);
    const pdfUrl = text(req.body?.pdfUrl, 1000);
    if (!title) { res.status(400).json({ success: false, message: "Give the paper a title" }); return; }
    if (!/^https:\/\//i.test(pdfUrl)) { res.status(400).json({ success: false, message: "Upload a PDF or paste a link that starts with https://" }); return; }
    const values = [
      title, text(req.body?.category, 80), Math.max(0, Math.min(5000, Math.floor(Number(req.body?.pageCount) || 0))),
      pdfUrl, pick(req.body?.status, ["draft", "published"] as const, "draft"),
    ];
    const id = text(req.body?.id, 64);
    const row = id
      ? await queryOne("UPDATE notes SET title = ?, category = ?, page_count = ?, pdf_url = ?, status = ? WHERE id = ? RETURNING *", [...values, id])
      : await queryOne("INSERT INTO notes (title, category, page_count, pdf_url, status) VALUES (?, ?, ?, ?, ?) RETURNING *", values);
    if (!row) { res.status(404).json({ success: false, message: "Paper not found" }); return; }
    res.json({ success: true, note: toPaper(row) });
  }));

  app.post("/api/notes-admin-delete", requireAdmin, asyncHandler(async (req, res) => {
    await execute("DELETE FROM notes WHERE id = ?", [text(req.body?.id, 64)]);
    res.json({ success: true });
  }));

  // ── Mock tests (admin uploads, students attempt) ─────────────
  // "institute" = mock test from a coaching institute; "subject" = subject-wise CEE quiz.
  const instituteKind = (value: unknown) => (value === "subject" ? "subject" : "institute");

  const cleanInstituteQuestions = (value: unknown) => (Array.isArray(value) ? value : []).slice(0, 300).map((raw) => {
    const q = asObject(raw);
    const options = (Array.isArray(q.options) ? q.options : []).slice(0, 8).map((o) => text(o, 4000));
    const answer = Math.floor(Number(q.answer));
    return {
      q: text(q.q, 8000),
      options,
      answer: answer >= 0 && answer < options.length ? answer : 0,
      explanation: text(q.explanation, 8000),
      subject: text(q.subject, 40),
      chapter: text(q.chapter, 120),
    };
  }).filter((q) => q.q && q.options.length >= 2);

  const toInstituteTest = (row: Record<string, unknown>) => ({
    id: String(row.id),
    title: String(row.title || ""),
    institute: String(row.institute || ""),
    heldOn: row.held_on ? new Date(row.held_on as string).toISOString().slice(0, 10) : "",
    subject: String(row.subject || "Mixed"),
    durationMin: Number(row.duration_min || 0),
    about: String(row.about || ""),
    pdfUrl: String(row.pdf_url || ""),
    questions: Array.isArray(row.questions) ? row.questions : typeof row.questions === "string" ? JSON.parse(row.questions as string) : [],
    status: String(row.status || "draft"),
    kind: instituteKind(row.kind),
    updatedAt: row.updated_at ? new Date(row.updated_at as string).getTime() : 0,
  });

  app.get("/api/institute-tests", asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const rows = await queryRows("SELECT * FROM cee_institute_tests WHERE status = 'published' ORDER BY held_on DESC NULLS LAST, created_at DESC", []);
    res.json({ success: true, tests: rows.map((r) => toInstituteTest(r as Record<string, unknown>)) });
  }));

  app.post("/api/institute-tests-admin-list", requireAdmin, asyncHandler(async (_req, res) => {
    const rows = await queryRows("SELECT * FROM cee_institute_tests ORDER BY held_on DESC NULLS LAST, created_at DESC", []);
    res.json({ success: true, tests: rows.map((r) => toInstituteTest(r as Record<string, unknown>)) });
  }));

  app.post("/api/institute-tests-admin", requireAdmin, asyncHandler(async (req, res) => {
    const input = asObject(req.body?.test);
    const title = text(input.title, 160);
    if (!title) { res.status(400).json({ success: false, message: "Test title is required" }); return; }
    const heldOn = /^\d{4}-\d{2}-\d{2}$/.test(text(input.heldOn, 10)) ? text(input.heldOn, 10) : null;
    const pdfUrl = text(input.pdfUrl, 1000);
    if (pdfUrl && !/^https:\/\//i.test(pdfUrl)) { res.status(400).json({ success: false, message: "PDF link must start with https://" }); return; }
    const questions = cleanInstituteQuestions(input.questions);
    const status = input.status === "published" ? "published" : "draft";
    if (status === "published" && !questions.length && !pdfUrl) {
      res.status(400).json({ success: false, message: "Add questions or a PDF before publishing" }); return;
    }
    const values = [
      title, text(input.institute, 120), heldOn, text(input.subject, 40) || "Mixed",
      Math.max(0, Math.min(600, Math.floor(Number(input.durationMin) || 0))),
      text(input.about, 1000), pdfUrl, JSON.stringify(questions), status, instituteKind(input.kind),
    ];
    const id = text(input.id, 64);
    if (id) {
      await execute(
        `UPDATE cee_institute_tests SET title = ?, institute = ?, held_on = ?, subject = ?, duration_min = ?, about = ?, pdf_url = ?,
         questions = ?::jsonb, status = ?, kind = ?, updated_at = NOW() WHERE id = ?`,
        [...values, id],
      );
      res.json({ success: true, id });
      return;
    }
    const row = await queryOne(
      `INSERT INTO cee_institute_tests (title, institute, held_on, subject, duration_min, about, pdf_url, questions, status, kind)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?) RETURNING id`,
      values,
    );
    res.status(201).json({ success: true, id: String(row?.id || "") });
  }));

  app.post("/api/institute-tests-admin-delete", requireAdmin, asyncHandler(async (req, res) => {
    const id = text(req.body?.id, 64);
    if (!id) { res.status(400).json({ success: false, message: "Test id is required" }); return; }
    await execute("DELETE FROM cee_institute_tests WHERE id = ?", [id]);
    res.json({ success: true });
  }));

  // ── Finished tests feed the weekly leaderboard ──────────────
  const CEE_MAX_QUESTIONS = 300;
  const toCount = (value: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(value) || 0)));

  app.post("/api/cee-attempt", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Account not verified on this device" }); return; }
    const id = text(req.body?.id, 64);
    if (!id) { res.status(400).json({ success: false, message: "Attempt id is required" }); return; }
    const total = toCount(req.body?.total, CEE_MAX_QUESTIONS);
    const correct = toCount(req.body?.correct, total);
    const wrong = toCount(req.body?.wrong, total - correct);
    const durationSec = toCount(req.body?.durationSec, 6 * 60 * 60);
    // At most 40 tests a day count, so the board can't be flooded.
    const today = await queryOne("SELECT COUNT(*)::int AS n FROM cee_attempts WHERE user_id = ? AND created_at > NOW() - INTERVAL '1 day'", [user.id]);
    if (Number(today?.n || 0) >= 40) { res.json({ success: true, counted: false }); return; }
    await execute(
      `INSERT INTO cee_attempts (id, user_id, title, correct, wrong, total, duration_sec) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, id) DO NOTHING`,
      [id, user.id, text(req.body?.title, 160), correct, wrong, total, durationSec],
    );
    res.json({ success: true, counted: true });
  }));

  app.get("/api/cee-leaderboard", asyncHandler(async (req, res) => {
    const range = pick(req.query.range, ["week", "all"] as const, "week");
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 10));
    const userId = text(req.query.userId, 128);
    const since = range === "week" ? "WHERE a.created_at > NOW() - INTERVAL '7 days'" : "";
    const ranked = `
      SELECT a.user_id, SUM(a.correct)::int AS points, COUNT(*)::int AS tests,
             RANK() OVER (ORDER BY SUM(a.correct) DESC) AS rank
      FROM cee_attempts a ${since} GROUP BY a.user_id`;
    const top = await queryRows(
      `SELECT r.user_id, r.points, r.tests, r.rank, u.name, u.avatar_url
       FROM (${ranked}) r JOIN users u ON u.id = r.user_id
       WHERE r.points > 0 AND u.status IS DISTINCT FROM 'blocked'
       ORDER BY r.rank, u.name LIMIT ?`,
      [limit],
    );
    const mine = userId ? await queryOne(`SELECT points, tests, rank FROM (${ranked}) r WHERE r.user_id = ?`, [userId]) : null;
    res.json({
      success: true,
      leaders: top.map((row) => ({
        name: String(row.name || "Student"),
        avatar: row.avatar_url ? String(row.avatar_url) : null,
        points: Number(row.points),
        tests: Number(row.tests),
        rank: Number(row.rank),
        isMe: Boolean(userId) && String(row.user_id) === userId,
      })),
      me: mine ? { points: Number(mine.points), tests: Number(mine.tests), rank: Number(mine.rank) } : null,
    });
  }));

  // ── Community feed ────────────────────────────────────────────
  // Students post (optionally anonymously), like and comment. Admin replies carry a verified badge.
  // Anonymous posts hide the author from other students; admins can still see who wrote them.
  const COMMUNITY_PAGE = 20;
  const cleanBody = (value: unknown, max: number) => String(value ?? "").replace(/\r\n/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim().slice(0, max);
  const communityImage = (value: unknown) => {
    const url = String(value ?? "").trim();
    if (!url) return null;
    const base = supabaseProjectUrl();
    return base && url.startsWith(`${base}/storage/v1/object/public/images/community/`) && url.length < 600 ? url : undefined;
  };
  const authorOf = (row: Record<string, unknown>, viewerId: string, forAdmin = false) => {
    if (row.is_admin) return { name: "CEE Wala Dai", avatar: null, isAdmin: true, isAnonymous: false, isMe: false };
    const isMe = Boolean(viewerId) && String(row.user_id) === viewerId;
    if (row.anonymous && !forAdmin) return { name: isMe ? "You (anonymous)" : "Anonymous student", avatar: null, isAdmin: false, isAnonymous: true, isMe };
    return { name: String(row.author_name || "Student"), avatar: row.author_avatar ? String(row.author_avatar) : null, isAdmin: false, isAnonymous: Boolean(row.anonymous), isMe };
  };

  const loadPosts = async (viewerId: string, opts: { before?: string; forAdmin?: boolean; limit?: number }) => {
    const params: unknown[] = [viewerId || ""];
    const where: string[] = [];
    // Leaves out what this student reported and who they blocked.
    const allowed = (table: "p" | "c", column: "post_id" | "comment_id") =>
      `NOT EXISTS (SELECT 1 FROM community_blocks b WHERE b.blocker_id = ? AND b.blocked_id = ${table}.user_id AND (NOT b.anonymous OR ${table}.anonymous))
       AND NOT EXISTS (SELECT 1 FROM community_reports r WHERE r.reporter_id = ? AND r.${column} = ${table}.id)`;
    if (!opts.forAdmin) {
      where.push("p.status = 'visible'", allowed("p", "post_id"));
      params.push(viewerId, viewerId);
    }
    if (opts.before) { params.push(opts.before); where.push(`p.created_at < ?::timestamptz`); }
    params.push(opts.limit ?? COMMUNITY_PAGE);
    const posts = await queryRows(
      `SELECT p.id, p.user_id, p.is_admin, p.anonymous, p.body, p.image_url, p.status, p.created_at,
              u.name AS author_name, u.avatar_url AS author_avatar,
              (SELECT COUNT(*)::int FROM community_likes l WHERE l.post_id = p.id) AS likes,
              EXISTS (SELECT 1 FROM community_likes l WHERE l.post_id = p.id AND l.user_id = ?) AS liked,
              EXISTS (SELECT 1 FROM community_comments c WHERE c.post_id = p.id AND c.is_admin) AS admin_replied
       FROM community_posts p LEFT JOIN users u ON u.id = p.user_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY p.created_at DESC LIMIT ?`,
      params,
    );
    const ids = posts.map((p) => String(p.id));
    const comments = ids.length
      ? await queryRows(
        `SELECT c.id, c.post_id, c.user_id, c.is_admin, c.anonymous, c.body, c.created_at, u.name AS author_name, u.avatar_url AS author_avatar
         FROM community_comments c LEFT JOIN users u ON u.id = c.user_id
         WHERE c.post_id = ANY(?::text[]) ${opts.forAdmin ? "" : `AND ${allowed("c", "comment_id")}`} ORDER BY c.created_at ASC`,
        opts.forAdmin ? [ids] : [ids, viewerId, viewerId],
      )
      : [];
    const byPost = new Map<string, Record<string, unknown>[]>();
    for (const c of comments) {
      const list = byPost.get(String(c.post_id)) ?? [];
      list.push(c);
      byPost.set(String(c.post_id), list);
    }
    return posts.map((p) => ({
      id: String(p.id),
      body: String(p.body || ""),
      imageUrl: p.image_url ? String(p.image_url) : null,
      createdAt: new Date(String(p.created_at)).toISOString(),
      hidden: p.status === "hidden",
      likes: Number(p.likes),
      liked: Boolean(p.liked),
      commentCount: byPost.get(String(p.id))?.length ?? 0,
      adminReplied: Boolean(p.admin_replied),
      author: authorOf(p, viewerId, opts.forAdmin),
      comments: (byPost.get(String(p.id)) ?? []).map((c) => ({
        id: String(c.id),
        body: String(c.body || ""),
        createdAt: new Date(String(c.created_at)).toISOString(),
        author: authorOf(c, viewerId, opts.forAdmin),
      })),
    }));
  };

  app.get("/api/community-posts", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.query.userId, 128), text(req.query.deviceId, 128));
    const before = text(req.query.before, 40);
    const posts = await loadPosts(user ? String(user.id) : "", { before: before || undefined });
    res.json({ success: true, posts, hasMore: posts.length === COMMUNITY_PAGE, termsAccepted: Boolean(user?.community_terms_at) });
  }));

  /** Community rules come first. Answers the request and returns false when they haven't been accepted. */
  const acceptedRules = (user: DbUser, res: Response) => {
    if (user.community_terms_at) return true;
    res.status(403).json({ success: false, termsRequired: true, message: "Please accept the community rules first. If you don't see them, update the app." });
    return false;
  };

  /** Upload link for a signed-in student's photo. Setup details are for the admin, not for students. */
  const sendStudentUploadLink = async (req: Request, res: Response, folder: "community" | "profiles") => {
    const path = req.body?.contentType === "image/svg+xml" ? "" : imagePath(folder, req.body?.contentType);
    if (!path) { res.status(400).json({ success: false, message: "Please choose a JPG or PNG photo." }); return; }
    try {
      res.json(await signStorageUpload("images", path));
    } catch (error) {
      if (!(error instanceof StorageError)) throw error;
      console.error(error.message);
      res.status(503).json({ success: false, message: folder === "community" ? "Photos can't be added right now. You can still post without one." : "Photos can't be changed right now. Please try again later." });
    }
  };

  app.post("/api/community-upload-sign", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again to post." }); return; }
    await sendStudentUploadLink(req, res, "community");
  }));

  // Profile photo upload for the signed-in student (the token check runs in requireStudentForClaimedUser).
  app.post("/api/profile-upload-sign", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again to change your photo." }); return; }
    await sendStudentUploadLink(req, res, "profiles");
  }));

  app.post("/api/community-posts", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again to post." }); return; }
    if (!acceptedRules(user, res)) return;
    const body = cleanBody(req.body?.body, 2000);
    const imageUrl = communityImage(req.body?.imageUrl);
    if (imageUrl === undefined) { res.status(400).json({ success: false, message: "That image couldn't be used. Please upload it again." }); return; }
    if (!body && !imageUrl) { res.status(400).json({ success: false, message: "Write something or add a photo." }); return; }
    const today = await queryOne("SELECT COUNT(*)::int AS n FROM community_posts WHERE user_id = ? AND created_at > NOW() - INTERVAL '1 day'", [user.id]);
    if (Number(today?.n || 0) >= 15) { res.status(429).json({ success: false, message: "You've posted a lot today. Try again tomorrow." }); return; }
    await execute(
      "INSERT INTO community_posts (user_id, anonymous, body, image_url) VALUES (?, ?, ?, ?)",
      [user.id, Boolean(req.body?.anonymous), body, imageUrl],
    );
    res.json({ success: true });
  }));

  app.post("/api/community-like", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again." }); return; }
    const postId = text(req.body?.postId, 64);
    const removed = await queryOne("DELETE FROM community_likes WHERE post_id = ? AND user_id = ? RETURNING post_id", [postId, user.id]);
    if (!removed) await execute("INSERT INTO community_likes (post_id, user_id) SELECT id, ? FROM community_posts WHERE id = ? AND status = 'visible' ON CONFLICT DO NOTHING", [user.id, postId]);
    const count = await queryOne("SELECT COUNT(*)::int AS n FROM community_likes WHERE post_id = ?", [postId]);
    res.json({ success: true, liked: !removed, likes: Number(count?.n || 0) });
  }));

  app.post("/api/community-comments", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again to comment." }); return; }
    if (!acceptedRules(user, res)) return;
    const postId = text(req.body?.postId, 64);
    const body = cleanBody(req.body?.body, 1000);
    if (!body) { res.status(400).json({ success: false, message: "Write a comment first." }); return; }
    const post = await queryOne("SELECT id FROM community_posts WHERE id = ? AND status = 'visible'", [postId]);
    if (!post) { res.status(404).json({ success: false, message: "This post is no longer available." }); return; }
    const today = await queryOne("SELECT COUNT(*)::int AS n FROM community_comments WHERE user_id = ? AND created_at > NOW() - INTERVAL '1 day'", [user.id]);
    if (Number(today?.n || 0) >= 100) { res.status(429).json({ success: false, message: "Comment limit reached for today." }); return; }
    await execute("INSERT INTO community_comments (post_id, user_id, anonymous, body) VALUES (?, ?, ?, ?)", [postId, user.id, Boolean(req.body?.anonymous), body]);
    res.json({ success: true });
  }));

  app.post("/api/community-delete", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again." }); return; }
    const postId = text(req.body?.postId, 64);
    const commentId = text(req.body?.commentId, 64);
    const removed = postId ? await queryOne("DELETE FROM community_posts WHERE id = ? AND user_id = ? RETURNING image_url", [postId, user.id]) : null;
    if (removed) await deletePhotos([removed.image_url]);
    if (commentId) await execute("DELETE FROM community_comments WHERE id = ? AND user_id = ?", [commentId, user.id]);
    res.json({ success: true });
  }));

  // Reporting, blocking and the community rules.
  const REPORT_REASONS = ["spam", "abuse", "sexual", "violence", "false", "privacy", "other"] as const;

  /** The post or comment named in the request, with its author. Admin posts can't be reported or blocked. */
  const communityTarget = async (body: Record<string, unknown> | undefined) => {
    const postId = text(body?.postId, 64);
    const commentId = text(body?.commentId, 64);
    if (Boolean(postId) === Boolean(commentId)) return null;
    const row = await queryOne(`SELECT id, user_id, anonymous FROM ${postId ? "community_posts" : "community_comments"} WHERE id = ? AND user_id IS NOT NULL`, [postId || commentId]);
    return row ? { postId: postId || null, commentId: commentId || null, authorId: String(row.user_id), anonymous: Boolean(row.anonymous) } : null;
  };

  app.post("/api/community-terms", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again." }); return; }
    await execute("UPDATE users SET community_terms_at = COALESCE(community_terms_at, NOW()) WHERE id = ?", [user.id]);
    res.json({ success: true });
  }));

  app.post("/api/community-report", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again." }); return; }
    const reason = REPORT_REASONS.find((item) => item === req.body?.reason);
    if (!reason) { res.status(400).json({ success: false, message: "Choose a reason." }); return; }
    const target = await communityTarget(req.body);
    if (!target) { res.status(404).json({ success: false, message: "This is no longer available." }); return; }
    if (target.authorId === String(user.id)) { res.status(400).json({ success: false, message: "You can delete your own posts instead." }); return; }
    const today = await queryOne("SELECT COUNT(*)::int AS n FROM community_reports WHERE reporter_id = ? AND created_at > NOW() - INTERVAL '1 day'", [user.id]);
    if (Number(today?.n || 0) >= 50) { res.status(429).json({ success: false, message: "Report limit reached for today." }); return; }
    await execute(
      "INSERT INTO community_reports (reporter_id, post_id, comment_id, reason, details) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
      [user.id, target.postId, target.commentId, reason, cleanBody(req.body?.details, 500)],
    );
    res.json({ success: true });
  }));

  app.post("/api/community-block", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again." }); return; }
    const target = await communityTarget(req.body);
    if (!target) { res.status(404).json({ success: false, message: "This is no longer available." }); return; }
    if (target.authorId === String(user.id)) { res.status(400).json({ success: false, message: "You can't block yourself." }); return; }
    await execute(
      "INSERT INTO community_blocks (blocker_id, blocked_id, anonymous) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
      [user.id, target.authorId, target.anonymous],
    );
    res.json({ success: true });
  }));

  app.post("/api/community-blocks", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again." }); return; }
    const rows = await queryRows(
      "SELECT b.id, b.anonymous, b.created_at, u.name FROM community_blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ? ORDER BY b.created_at DESC",
      [user.id],
    );
    res.json({ success: true, blocks: rows.map((row) => ({
      id: String(row.id),
      name: row.anonymous ? "Anonymous student" : String(row.name || "Student"),
      createdAt: new Date(String(row.created_at)).toISOString(),
    })) });
  }));

  app.post("/api/community-unblock", asyncHandler(async (req, res) => {
    const user = await verifyStudentDevice(text(req.body?.userId, 128), text(req.body?.deviceId, 128));
    if (!user) { res.status(403).json({ success: false, message: "Please log in again." }); return; }
    await execute("DELETE FROM community_blocks WHERE id = ? AND blocker_id = ?", [text(req.body?.id, 64), user.id]);
    res.json({ success: true });
  }));

  // Admin: open reports, one entry per post or comment, most reported first.
  app.post("/api/community-admin-reports", requireAdmin, asyncHandler(async (_req, res) => {
    const rows = await queryRows(
      `SELECT r.post_id, r.comment_id, COUNT(*)::int AS reports, MAX(r.created_at) AS last_at,
              array_agg(DISTINCT r.reason) AS reasons, array_remove(array_agg(DISTINCT r.details), '') AS details,
              COALESCE(p.body, c.body) AS body, p.image_url, u.id AS author_id, u.name AS author_name, u.status AS author_status
       FROM community_reports r
       LEFT JOIN community_posts p ON p.id = r.post_id
       LEFT JOIN community_comments c ON c.id = r.comment_id
       JOIN users u ON u.id = COALESCE(p.user_id, c.user_id)
       WHERE r.resolved_at IS NULL
       GROUP BY r.post_id, r.comment_id, p.body, c.body, p.image_url, u.id, u.name, u.status
       ORDER BY reports DESC, last_at DESC LIMIT 100`,
    );
    res.json({ success: true, reports: rows.map((row) => ({
      id: String(row.post_id || row.comment_id),
      kind: row.post_id ? "post" : "comment",
      reports: Number(row.reports),
      reasons: row.reasons as string[],
      details: row.details as string[],
      body: String(row.body || ""),
      imageUrl: row.image_url ? String(row.image_url) : null,
      lastAt: new Date(String(row.last_at)).toISOString(),
      author: { id: String(row.author_id), name: String(row.author_name || "Student"), blocked: row.author_status === "blocked" },
    })) });
  }));

  // Admin: see everything (with real names), reply with the verified badge, post announcements, moderate.
  app.post("/api/community-admin-list", requireAdmin, asyncHandler(async (req, res) => {
    const before = text(req.body?.before, 40);
    const posts = await loadPosts("", { before: before || undefined, forAdmin: true, limit: 40 });
    res.json({ success: true, posts, hasMore: posts.length === 40 });
  }));

  app.post("/api/community-admin-reply", requireAdmin, asyncHandler(async (req, res) => {
    const postId = text(req.body?.postId, 64);
    const body = cleanBody(req.body?.body, 2000);
    if (!postId || !body) { res.status(400).json({ success: false, message: "Write a reply first." }); return; }
    await execute("INSERT INTO community_comments (post_id, is_admin, body) VALUES (?, TRUE, ?)", [postId, body]);
    res.json({ success: true });
  }));

  app.post("/api/community-admin-post", requireAdmin, asyncHandler(async (req, res) => {
    const body = cleanBody(req.body?.body, 4000);
    const imageUrl = communityImage(req.body?.imageUrl);
    if (imageUrl === undefined) { res.status(400).json({ success: false, message: "That image couldn't be used. Please upload it again." }); return; }
    if (!body && !imageUrl) { res.status(400).json({ success: false, message: "Write something first." }); return; }
    await execute("INSERT INTO community_posts (is_admin, body, image_url) VALUES (TRUE, ?, ?)", [body, imageUrl]);
    res.json({ success: true });
  }));

  app.post("/api/community-admin-moderate", requireAdmin, asyncHandler(async (req, res) => {
    const action = pick(req.body?.action, ["hide", "show", "delete", "delete-comment", "keep"] as const, "hide");
    const id = text(req.body?.id, 64);
    if (!id) { res.status(400).json({ success: false, message: "Missing id" }); return; }
    if (action === "delete") {
      const removed = await queryOne("DELETE FROM community_posts WHERE id = ? RETURNING image_url", [id]);
      if (removed) await deletePhotos([removed.image_url]);
    }
    else if (action === "delete-comment") await execute("DELETE FROM community_comments WHERE id = ?", [id]);
    else if (action === "keep") await execute("UPDATE community_reports SET resolved_at = NOW() WHERE post_id = ? OR comment_id = ?", [id, id]);
    else {
      await execute("UPDATE community_posts SET status = ? WHERE id = ?", [action === "hide" ? "hidden" : "visible", id]);
      if (action === "hide") await execute("UPDATE community_reports SET resolved_at = NOW() WHERE post_id = ?", [id]);
    }
    res.json({ success: true });
  }));

  app.use("/api", (req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: `API route not found: ${req.method} ${req.originalUrl || req.url}`,
    });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof EmailDeliveryError) {
      res.status(503).json({ success: false, emailFailed: true, message: error.message });
      return;
    }
    // Only admins reach this: student uploads answer for themselves.
    if (error instanceof StorageError) {
      res.status(error.notSetUp ? 503 : 502).json({ success: false, message: error.message });
      return;
    }
    console.error(error);
    const message = process.env.NODE_ENV === "production"
      ? "Internal server error"
      : error instanceof Error ? error.message : "Internal server error";
    res.status(500).json({ success: false, message });
  });

  return app;
};
