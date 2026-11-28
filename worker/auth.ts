// Passwoerter, Tokens und Session-Cookie. Nur Web Crypto, laeuft in Workers und Node.
const enc = new TextEncoder();
const ITERATIONS = 100_000; // Obergrenze fuer PBKDF2 in Cloudflare Workers

export const SESSION_COOKIE = "__Host-rmdsc";
export const SESSION_DAYS = 14;

function b64url(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
export async function sha256(s: string) {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", enc.encode(s)),
  );
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}
export function equalBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
export function equalStrings(a: string, b: string) {
  return equalBytes(enc.encode(a), enc.encode(b));
}
async function derive(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations },
      key,
      256,
    ),
  );
}
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${b64url(salt)}$${b64url(hash)}`;
}
export async function verifyPassword(password: string, stored: string | null) {
  const [scheme, iter, salt, hash] = (stored || "").split("$");
  if (scheme !== "pbkdf2" || !salt || !hash) {
    // Gleiche Rechenzeit wie bei einem echten Konto, damit sich nicht erraten
    // laesst, welche Adressen existieren.
    await derive(password, new Uint8Array(16), ITERATIONS);
    return false;
  }
  const actual = await derive(password, fromB64url(salt), Number(iter));
  return equalBytes(actual, fromB64url(hash));
}
// Gleiche Regeln wie bisher in Supabase: mindestens 12 Zeichen, Klein- und
// Grossbuchstabe, Ziffer und Sonderzeichen.
export function passwordProblem(password: unknown) {
  if (typeof password !== "string" || password.length < 12)
    return "Das Passwort braucht mindestens 12 Zeichen.";
  if (password.length > 200) return "Das Passwort ist zu lang.";
  if (
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  )
    return "Das Passwort braucht Klein- und Großbuchstaben, eine Ziffer und ein Sonderzeichen.";
  return null;
}
export function readCookie(request: Request, name: string) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}
export function sessionCookie(token: string) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}`;
}
export function clearCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}
