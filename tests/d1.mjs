// Nachbildung der Cloudflare-D1-Schnittstelle mit node:sqlite fuer die Tests.
// D1 erzwingt Fremdschluessel; das schalten wir hier ebenfalls ein.
import { DatabaseSync } from "node:sqlite";

const norm = (v) =>
  v === undefined
    ? null
    : typeof v === "boolean"
      ? Number(v)
      : v instanceof ArrayBuffer
        ? new Uint8Array(v)
        : v;
const reads = (sql) => /^\s*select/i.test(sql);

export function createD1() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  const exec = (sql, params) => {
    const st = sqlite.prepare(sql);
    if (reads(sql)) return { results: st.all(...params) };
    const r = st.run(...params);
    return { results: [], meta: { changes: Number(r.changes) } };
  };
  class Statement {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }
    bind(...params) {
      return new Statement(this.sql, params.map(norm));
    }
    async all() {
      return { results: sqlite.prepare(this.sql).all(...this.params) };
    }
    async first() {
      return sqlite.prepare(this.sql).get(...this.params) ?? null;
    }
    async run() {
      return exec(this.sql, this.params);
    }
  }
  return {
    sqlite,
    prepare: (sql) => new Statement(sql),
    // Wie D1: ein Batch ist eine Transaktion.
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const out = statements.map((s) => exec(s.sql, s.params));
        sqlite.exec("COMMIT");
        return out;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
