import { test } from "node:test";
import assert from "node:assert/strict";
import { berlinISO, berlinDate, time } from "../src/time.ts";
test("Kalender verwendet Berlin auch auf Reisen: Winter, Sommer und Monatsgrenzen", () => {
  assert.equal(berlinISO("2026-01-15", "10:00"), "2026-01-15T09:00:00.000Z");
  assert.equal(berlinISO("2026-07-15", "10:00"), "2026-07-15T08:00:00.000Z");
  assert.equal(berlinDate("2026-07-31T23:30:00Z"), "2026-08-01");
  assert.equal(time("2026-07-31T23:30:00Z"), "01:30");
  assert.throws(() => berlinISO("2026-03-29", "02:30"), /Zeitumstellung/);
});
