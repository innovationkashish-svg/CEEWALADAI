import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

/**
 * Sign-in with Google, Facebook and TikTok.
 *
 * 1. The app makes a random secret, keeps it, and opens /api/social-start with only its SHA-256 ("challenge").
 * 2. The provider sends the student back to /api/social-callback, where the server reads their profile.
 * 3. The browser gets a one-time ticket. /api/social-finish trades it for a session, but only together
 *    with the secret from step 1, so a copied link or ticket is useless on another device.
 *
 * A provider is offered only when both of its settings are present on the server and it isn't paused.
 */
export const SOCIAL_PROVIDERS = ["google", "facebook", "tiktok"] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];
export type SocialProfile = {
  provider: SocialProvider;
  id: string;
  name: string;
  email: string;
  /** Only true when the provider itself vouches for the address. */
  emailVerified: boolean;
  picture: string;
};
export type SocialState = { provider: SocialProvider; challenge: string; inApp: boolean };

const STATE_TTL_MS = 10 * 60 * 1000;
const FACEBOOK_VERSION = "v27.0";
const KEYS: Record<SocialProvider, [id: string, secret: string]> = {
  google: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  facebook: ["FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"],
  tiktok: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"],
};

const env = (name: string) => process.env[name]?.trim() || "";
const keysOf = (provider: SocialProvider) => ({ id: env(KEYS[provider][0]), secret: env(KEYS[provider][1]) });
const sign = (value: string, secret: string, use: string) => createHmac("sha256", `${use}:${secret}`).update(value).digest("base64url");

export const isSocialProvider = (value: unknown): value is SocialProvider => SOCIAL_PROVIDERS.includes(value as SocialProvider);
/** Providers switched off for now, e.g. SOCIAL_PAUSED=facebook,tiktok. Their buttons say "coming soon" and their keys stay in place. */
const isPaused = (provider: SocialProvider) => env("SOCIAL_PAUSED").toLowerCase().split(/[\s,]+/).includes(provider);
export const socialProviderReady = (provider: SocialProvider) => {
  const { id, secret } = keysOf(provider);
  return Boolean(!isPaused(provider) && id && secret && env("AUTH_SECRET"));
};
export const isChallenge = (value: string) => /^[A-Za-z0-9_-]{43}$/.test(value);
export const challengeOf = (secret: string) => createHash("sha256").update(secret).digest("base64url");

/** The address registered with all three providers. It has to match theirs exactly. */
const redirectUri = (site: string) => `${site}/api/social-callback`;

/** Google's PKCE secret, worked out from the signed state so nothing has to be stored in between. */
const pkceVerifier = (state: string) => sign(state, env("AUTH_SECRET"), "social-pkce");

function packState(state: SocialState) {
  const body = Buffer.from(JSON.stringify({ ...state, nonce: randomBytes(12).toString("base64url"), exp: Date.now() + STATE_TTL_MS })).toString("base64url");
  return `${body}.${sign(body, env("AUTH_SECRET"), "social-state")}`;
}

/** The state we signed, or null if it was changed or is older than 10 minutes. */
export function readState(value: string): SocialState | null {
  const [body, signature] = value.split(".");
  if (!body || !signature || !env("AUTH_SECRET")) return null;
  const expected = Buffer.from(sign(body, env("AUTH_SECRET"), "social-state"));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const state = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<SocialState> & { exp?: number };
    if (!isSocialProvider(state.provider) || !isChallenge(String(state.challenge)) || !(Number(state.exp) > Date.now())) return null;
    return { provider: state.provider, challenge: String(state.challenge), inApp: state.inApp === true };
  } catch {
    return null;
  }
}

/** Where to send the student to sign in with the provider. */
export function authorizeUrl(request: SocialState, site: string) {
  const { id } = keysOf(request.provider);
  const state = packState(request);
  const common = { redirect_uri: redirectUri(site), response_type: "code", state };
  if (request.provider === "google") {
    return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      ...common, client_id: id, scope: "openid email profile", prompt: "select_account",
      code_challenge: challengeOf(pkceVerifier(state)), code_challenge_method: "S256",
    })}`;
  }
  if (request.provider === "facebook") {
    return `https://www.facebook.com/${FACEBOOK_VERSION}/dialog/oauth?${new URLSearchParams({ ...common, client_id: id, scope: "public_profile,email" })}`;
  }
  return `https://www.tiktok.com/v2/auth/authorize/?${new URLSearchParams({ ...common, client_key: id, scope: "user.info.basic" })}`;
}

async function call(step: string, url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  const data = await response.json().catch(() => ({})) as Record<string, any>;
  // Providers put the reason in the reply. It holds no secrets, and it is what the site owner needs to fix a setting.
  if (!response.ok) throw new Error(`${step} failed (${response.status}): ${JSON.stringify(data.error_description || data.error || "").slice(0, 300)}`);
  return data;
}

const form = (values: Record<string, string>): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(values).toString(),
});

/** Trades the provider's code for the student's profile. Provider tokens are used once and never stored. */
export async function fetchProfile(provider: SocialProvider, code: string, state: string, site: string): Promise<SocialProfile> {
  const { id, secret } = keysOf(provider);
  const redirect_uri = redirectUri(site);
  const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

  if (provider === "google") {
    const token = await call("Google token", "https://oauth2.googleapis.com/token", form({
      code, client_id: id, client_secret: secret, redirect_uri, grant_type: "authorization_code", code_verifier: pkceVerifier(state),
    }));
    // The ID token comes straight from Google over https, so its claims can be read without checking the signature.
    const claims = JSON.parse(Buffer.from(str(token.id_token).split(".")[1] || "", "base64url").toString("utf8")) as Record<string, unknown>;
    const issuerOk = ["accounts.google.com", "https://accounts.google.com"].includes(str(claims.iss));
    if (claims.aud !== id || !issuerOk || !(Number(claims.exp) * 1000 > Date.now()) || !str(claims.sub)) throw new Error("Google ID token was not issued for this app");
    return { provider, id: str(claims.sub), name: str(claims.name), email: str(claims.email), emailVerified: claims.email_verified === true, picture: str(claims.picture) };
  }

  if (provider === "facebook") {
    const token = await call("Facebook token", `https://graph.facebook.com/${FACEBOOK_VERSION}/oauth/access_token`, form({ client_id: id, client_secret: secret, redirect_uri, code }));
    const accessToken = str(token.access_token);
    const me = await call("Facebook profile", `https://graph.facebook.com/${FACEBOOK_VERSION}/me?${new URLSearchParams({
      fields: "id,name,email", appsecret_proof: createHmac("sha256", secret).update(accessToken).digest("hex"),
    })}`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!str(me.id)) throw new Error("Facebook sent no user id");
    // Facebook doesn't say whether the address was confirmed. Its photo links expire, so none is kept.
    return { provider, id: str(me.id), name: str(me.name), email: str(me.email), emailVerified: false, picture: "" };
  }

  const token = await call("TikTok token", "https://open.tiktokapis.com/v2/oauth/token/", form({
    client_key: id, client_secret: secret, code, grant_type: "authorization_code", redirect_uri,
  }));
  if (!str(token.access_token)) throw new Error(`TikTok token failed: ${str(token.error_description) || str(token.error)}`);
  const info = await call("TikTok profile", "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", {
    headers: { Authorization: `Bearer ${str(token.access_token)}` },
  });
  const user = info.data?.user ?? {};
  if (!str(user.open_id)) throw new Error("TikTok sent no user id");
  // TikTok never shares an email address, and its photo links expire.
  return { provider, id: str(user.open_id), name: str(user.display_name), email: "", emailVerified: false, picture: "" };
}
