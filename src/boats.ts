export type BoatIdentity = {
  [key: string]: unknown;
  name?: string;
  number?: number;
  sail_number?: string | null;
  location?: string;
  type_name?: string;
};

// Keep leading zeroes: sail numbers are identifiers, never numeric values.
export function normalizeSailNumber(value: unknown): string | null {
  if (value == null || value === "") return "";
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return "";
  if (text.length > 16) return null;
  const match = /^(?:GER\s*)?([0-9]{5,6})$/i.exec(text);
  return match ? `GER ${match[1]}` : null;
}

export function boatLabel(boat?: BoatIdentity | null): string {
  if (!boat) return "Boot";
  return [boat.name || "Boot", boat.sail_number].filter(Boolean).join(" · ");
}

export function matchesBoat(boat: BoatIdentity, query: string): boolean {
  const compact = (value: string) => value.toLocaleLowerCase("de-DE").replace(/\s+/g, "");
  return compact([boat.name, boat.number, boat.sail_number, boat.location,boat.type_name].join(" "))
    .includes(compact(query));
}
