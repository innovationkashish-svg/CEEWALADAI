/** Screen to open after signing in, when the student was sent to sign in from somewhere else. */
const KEY = "ceewala_after_sign_in";
type Screen = "/" | "/delete-account";

export function returnAfterSignIn(screen: Screen) {
  try { sessionStorage.setItem(KEY, screen); } catch { /* storage blocked: Home opens instead */ }
}

export function afterSignIn(): Screen {
  try { return sessionStorage.getItem(KEY) === "/delete-account" ? "/delete-account" : "/"; } catch { return "/"; }
}

export function clearAfterSignIn() {
  try { sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
}
