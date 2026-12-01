// Alle Daten kommen vom eigenen Cloudflare Worker (worker/index.ts). Die Sitzung
// liegt in einem HttpOnly-Cookie; der Browser speichert keine Vereinsdaten.
export type Row = { id: string; [key: string]: any };
export type Session = { user: { id: string; email: string } };
export async function api<T = any>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Anfrage fehlgeschlagen");
  return data as T;
}
// Fotos verkleinern, bevor sie hochgeladen werden: laengste Seite 1600 px, JPEG.
// Spart Speicher (D1) und Datenvolumen; fuer Schadensfotos reicht das.
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Dieses Foto kann nicht geöffnet werden. Bitte eine gültige JPEG-, PNG- oder WebP-Datei auswählen.");
  });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/jpeg", quality),
    );
    if (blob && blob.size <= 1_400_000) return blob;
  }
  throw new Error("Das Foto ließ sich nicht ausreichend verkleinern.");
}
export const roleNames: Record<string, string> = {
  admin: "Admin",
  youth: "Jugendleitung",
  trainer: "Trainer",
  parent: "Eltern",
};
export const conditions: Record<string, string> = {
  ok: "In Ordnung",
  missing: "Fehlt",
  repair: "Reparatur nötig",
  replace: "Ersetzen",
};
export const date = (v: string) =>
  new Date(v).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
export { time } from "./time";
export function admin(body: Record<string, unknown>) {
  return api("/api/admin", body);
}
