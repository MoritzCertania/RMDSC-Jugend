// Leserechte, 1:1 uebertragen aus den frueheren Postgres-RLS-Funktionen
// (my_role, my_person, is_manager, group_ancestors, can_group, can_child,
// can_person, can_boat). Die Datenmenge eines Vereins ist klein; der Worker laedt
// alle Zeilen und filtert sie hier, bevor irgendetwas den Browser erreicht.
import type { Row, Role } from "./types.ts";

export type Data = Record<string, Row[]>;
export type Ctx = {
  uid: string;
  role: Role | null; // nur bei aktivem Profil gesetzt
  person: string | null;
  today: string; // Datum in Europe/Berlin, YYYY-MM-DD
};

export function berlinToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export class Policy {
  ctx: Ctx;
  data: Data;
  private people: Map<string, Row>;
  private groups: Map<string, Row>;
  constructor(ctx: Ctx, data: Data) {
    this.ctx = ctx;
    this.data = data;
    this.people = new Map((data.people || []).map((p) => [p.id, p]));
    this.groups = new Map((data.groups || []).map((g) => [g.id, g]));
  }
  get manager() {
    return this.ctx.role === "admin" || this.ctx.role === "youth";
  }
  // Gruppe selbst und alle uebergeordneten Gruppen.
  ancestors(g: string | null | undefined) {
    const chain = new Set<string>();
    let current = g ? this.groups.get(g) : undefined;
    while (current && !chain.has(current.id)) {
      chain.add(current.id);
      current = current.parent_id ? this.groups.get(current.parent_id) : undefined;
    }
    return chain;
  }
  canGroup(g: string | null | undefined): boolean {
    if (this.manager) return true;
    if (!g) return false;
    const { role, person } = this.ctx;
    if (role === "trainer") {
      const chain = this.ancestors(g);
      if (
        this.data.trainer_groups.some(
          (t) => t.trainer_id === person && chain.has(t.group_id),
        )
      )
        return true;
    }
    if (role === "parent")
      return this.data.guardians.some((r) => {
        if (r.guardian_id !== person) return false;
        const child = this.people.get(r.child_id);
        return !!child?.group_id && this.ancestors(child.group_id).has(g);
      });
    return false;
  }
  canChild(c: string): boolean {
    if (this.manager) return true;
    const p = this.people.get(c);
    if (!p || p.kind !== "child") return false;
    const { role, person } = this.ctx;
    if (role === "parent")
      return this.data.guardians.some(
        (r) => r.child_id === c && r.guardian_id === person,
      );
    if (role === "trainer") return this.canGroup(p.group_id);
    return false;
  }
  canPerson(p: string): boolean {
    if (this.manager) return true;
    const { role, person } = this.ctx;
    if (!role) return false;
    if (p === person) return true;
    if (this.canChild(p)) return true;
    if (
      role === "trainer" &&
      this.data.guardians.some((g) => g.guardian_id === p && this.canChild(g.child_id))
    )
      return true;
    return (
      (role === "parent" || role === "trainer") &&
      this.data.trainer_groups.some(
        (t) => t.trainer_id === p && this.canGroup(t.group_id),
      )
    );
  }
  canBoat(b: string): boolean {
    if (this.manager) return true;
    const { today, role } = this.ctx;
    // Eltern sehen den Opti schon vor Beginn der Zuordnung, Trainer erst ab Beginn.
    return this.data.assignments.some(
      (a) =>
        a.boat_id === b &&
        today <= a.ends_on &&
        (role === "parent" || today >= a.starts_on) &&
        this.canChild(a.child_id),
    );
  }
  canMedia(m: Row): boolean {
    if (m.boat_id) return this.canBoat(m.boat_id);
    if (m.person_id) return this.canChild(m.person_id);
    const regatta = (this.data.regattas || []).find(r => r.id === m.regatta_id);
    return !!regatta && this.canGroup(regatta.group_id);
  }
  // Alles, was dieses Konto lesen darf. Ohne aktive Rolle: nichts.
  visible(): Data {
    const empty = Object.fromEntries(
      Object.keys(this.data).map((t) => [t, [] as Row[]]),
    );
    if (!this.ctx.role) return empty;
    const d = this.data;
    return {
      notifications:(d.notifications||[]).filter(n=>n.user_id===this.ctx.uid),
      training_attendance:(d.training_attendance||[]).filter(r=>this.canChild(r.child_id)&&d.events.some(e=>e.id===r.event_id&&this.canGroup(e.group_id))),
      regattas: (d.regattas || []).filter(r => this.canGroup(r.group_id)),
      media: (d.media || []).filter(m => this.canMedia(m)),
      shopping_items:(d.shopping_items||[]).filter(i=>this.manager||i.created_by===this.ctx.uid||(i.boat_id&&this.canBoat(i.boat_id))),
      boat_types:d.boat_types||[],
      training_registrations:(d.training_registrations||[]).filter(r=>this.canChild(r.child_id)&&d.events.some(e=>e.id===r.event_id&&this.canGroup(e.group_id))),
      groups: d.groups,
      people: d.people.filter((p) => this.canPerson(p.id)),
      guardians: d.guardians.filter((r) => this.canChild(r.child_id)),
      trainer_groups: d.trainer_groups.filter(
        (t) => this.manager || this.canPerson(t.trainer_id),
      ),
      boats: d.boats.filter((b) => this.canBoat(b.id)),
      assignments: d.assignments.filter((a) => this.canChild(a.child_id)),
      parts: d.parts.filter((p) => this.canBoat(p.boat_id)),
      workshop: d.workshop.filter((w) => this.canBoat(w.boat_id)),
      photos: d.photos.filter((p) => this.canBoat(p.boat_id)),
      events: d.events.filter((e) => this.canGroup(e.group_id)),
      settings: d.settings,
    };
  }
}
