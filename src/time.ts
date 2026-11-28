export const time = (v: string) =>
  new Date(v).toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin",
  });
export function berlinDate(v: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(v));
}
// Resolve club wall time regardless of a device's timezone. Reject the skipped DST hour.
export function berlinISO(d: string, t: string) {
  const target = new Date(d + "T" + t + ":00Z");
  let result = target;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Berlin",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .format(result)
      .replace(" ", "T");
    const delta = target.getTime() - new Date(parts + "Z").getTime();
    if (!delta) break;
    result = new Date(result.getTime() + delta);
  }
  if (
    berlinDate(result.toISOString()) !== d ||
    time(result.toISOString()) !== t
  )
    throw new Error("Diese Uhrzeit existiert wegen der Zeitumstellung nicht.");
  return result.toISOString();
}
