import type { Env } from "./types.ts";

export function emailAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null;
}

export function mailConfig(env: Env): { origin: string; from: string } | null {
  if (!env.RESEND_API_KEY?.trim() || !env.MAIL_FROM || /[\r\n]/.test(env.MAIL_FROM)) return null;
  const from = env.MAIL_FROM.trim();
  const address = from.match(/<([^<>]+)>$/)?.[1] || from;
  if (!emailAddress(address)) return null;
  try {
    const origin = new URL(env.APP_ORIGIN || "");
    if (origin.protocol !== "https:" || origin.username || origin.password || origin.search || origin.hash || origin.pathname !== "/") return null;
    return { origin: origin.origin, from };
  } catch { return null; }
}

// The provider credential, recipient and reset URL must never appear in logs.
export async function sendPasswordReset(env: Env, email: string, link: string): Promise<void> {
  const config = mailConfig(env);
  if (!config) throw new Error("MAIL_NOT_CONFIGURED");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: config.from,
      to: [email],
      subject: "RMDSC Jugend: Dein neues Passwort",
      text: `Du hast ein neues Passwort für die RMDSC-Jugend-App angefordert.\n\nÖffne diesen Link und lege dein neues Passwort fest:\n${link}\n\nDer Link gilt eine Stunde und kann nur einmal verwendet werden. Falls du kein neues Passwort angefordert hast, ignoriere diese E-Mail. Dein bisheriges Passwort bleibt dann gültig.\n\nDein RMDSC-Jugendteam`,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`MAIL_PROVIDER_${res.status}`);
}
