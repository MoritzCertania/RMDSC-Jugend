import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canInvite,
  canManageAccount,
} from "../worker/permissions.ts";
test("Einladungen: nur Admin/Jugendleitung; keine Kindkonten, keine Jugendleitungs-Eskalation", () => {
  for (const actor of ["parent", "trainer", "", "anonymous"])
    for (const target of ["admin", "youth", "trainer", "parent"])
      assert.equal(canInvite(actor, target, "guardian"), false);
  assert.equal(canInvite("youth", "parent", "guardian"), true);
  for (const target of ["admin", "youth", "trainer"])
    assert.equal(canInvite("youth", target, "guardian"), false);
  for (const target of ["admin", "youth", "trainer", "parent"])
    assert.equal(canInvite("admin", target, "child"), false);
  assert.equal(canInvite("admin", "parent", "trainer"), false);
  assert.equal(canInvite("admin", "trainer", "guardian"), false);
  assert.equal(canInvite("admin", "trainer", "trainer"), true);
  assert.equal(canInvite("admin", "admin", "guardian"), true);
});
test("Kontoverwaltung: nur Admin, kein Löschen/Sperren des eigenen Kontos", () => {
  assert.equal(canManageAccount("admin", "one", "two"), true);
  assert.equal(canManageAccount("admin", "one", "one"), false);
  for (const actor of ["youth", "trainer", "parent", ""])
    assert.equal(canManageAccount(actor, "one", "two"), false);
  assert.equal(canManageAccount("admin", "one", ""), false);
});
