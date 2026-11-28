export const roles = ["admin", "youth", "trainer", "parent"];
export function canInvite(actor: string, target: string, kind: string) {
  return (
    roles.includes(target) &&
    (actor === "admin" || (actor === "youth" && target === "parent")) &&
    ((target === "parent" && kind === "guardian") ||
      (target === "trainer" && kind === "trainer") ||
      (["admin", "youth"].includes(target) && kind !== "child"))
  );
}
export function canManageAccount(
  actor: string,
  actorId: string,
  targetId: string,
) {
  return actor === "admin" && Boolean(targetId) && actorId !== targetId;
}
