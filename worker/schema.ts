// Datenbankschema fuer Cloudflare D1 (SQLite). Uebertragen aus der frueheren
// Supabase-Migration 202610130001_initial.sql. Pruefungen, die in Postgres als
// Trigger liefen, stehen jetzt im Worker (index.ts), die Leserechte in policy.ts.
// Die Migrationen laufen beim ersten API-Aufruf selbst; es braucht keinen
// manuellen Schritt nach dem Deploy.
import type { D1Database } from "./types.ts";

// UUID v4 direkt in SQL, damit Startdaten ohne gebundene Parameter auskommen.
const uuid = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`;
const now = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;
export const partNames = [
  "Rumpf",
  "Segel",
  "Mast",
  "Baum",
  "Spriet",
  "Schwert",
  "Ruder und Pinne",
  "Leinen",
  "Kleinteile",
];
const berlinYear = () =>
  Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Berlin",
      year: "numeric",
    }).format(new Date()),
  );

const initial = [
  `CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, pw_hash TEXT, created_at TEXT NOT NULL DEFAULT (${now}), confirmed_at TEXT)`,
  `CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL)`,
  `CREATE TABLE auth_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK (kind IN ('invite','recovery')), expires_at INTEGER NOT NULL, used_at INTEGER)`,
  `CREATE TABLE login_failures (key TEXT PRIMARY KEY, count INTEGER NOT NULL, first_at INTEGER NOT NULL)`,
  `CREATE TABLE groups (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 80), parent_id TEXT REFERENCES groups(id) ON DELETE RESTRICT, CHECK (parent_id IS NULL OR parent_id <> id))`,
  `CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120), kind TEXT NOT NULL CHECK (kind IN ('child','guardian','trainer')), email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', group_id TEXT REFERENCES groups(id) ON DELETE RESTRICT)`,
  `CREATE TABLE profiles (id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, person_id TEXT UNIQUE REFERENCES people(id) ON DELETE SET NULL, role TEXT NOT NULL CHECK (role IN ('admin','youth','trainer','parent')), active INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE guardians (child_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, guardian_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, PRIMARY KEY (child_id, guardian_id), CHECK (child_id <> guardian_id))`,
  `CREATE TABLE trainer_groups (trainer_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE, PRIMARY KEY (trainer_id, group_id))`,
  `CREATE TABLE boats (id TEXT PRIMARY KEY, number INTEGER NOT NULL UNIQUE CHECK (number > 0), name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80), location TEXT NOT NULL DEFAULT '', winter_steps TEXT NOT NULL DEFAULT '[false,false,false,false,false]', season INTEGER NOT NULL CHECK (season BETWEEN 2000 AND 2200))`,
  `CREATE TABLE assignments (id TEXT PRIMARY KEY, boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE, child_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, starts_on TEXT NOT NULL, ends_on TEXT NOT NULL, CHECK (ends_on >= starts_on))`,
  `CREATE TABLE parts (id TEXT PRIMARY KEY, boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE, name TEXT NOT NULL, condition TEXT NOT NULL DEFAULT 'ok' CHECK (condition IN ('ok','missing','repair','replace')), note TEXT NOT NULL DEFAULT '', UNIQUE (boat_id, name))`,
  `CREATE TABLE workshop (id TEXT PRIMARY KEY, boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE, part_id TEXT REFERENCES parts(id) ON DELETE CASCADE, title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200), note TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (${now}))`,
  `CREATE UNIQUE INDEX workshop_one_open_part ON workshop(part_id) WHERE part_id IS NOT NULL AND done = 0`,
  `CREATE TABLE photos (id TEXT PRIMARY KEY, boat_id TEXT NOT NULL REFERENCES boats(id) ON DELETE CASCADE, workshop_id TEXT REFERENCES workshop(id) ON DELETE SET NULL, part_id TEXT REFERENCES parts(id) ON DELETE CASCADE, path TEXT NOT NULL UNIQUE, mime TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL DEFAULT (${now}))`,
  `CREATE TABLE events (id TEXT PRIMARY KEY, title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160), starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, location TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL CHECK (kind IN ('training','regatta','other')), group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE RESTRICT, trainer_id TEXT NOT NULL REFERENCES people(id) ON DELETE RESTRICT, created_by TEXT REFERENCES users(id) ON DELETE SET NULL, CHECK (ends_at > starts_at))`,
  `CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), privacy_contact TEXT NOT NULL DEFAULT '', privacy_text TEXT NOT NULL DEFAULT '', retention_months INTEGER NOT NULL DEFAULT 24 CHECK (retention_months BETWEEN 1 AND 120))`,
  `CREATE TABLE winter_teams (id TEXT PRIMARY KEY REFERENCES boats(id) ON DELETE CASCADE, roles TEXT NOT NULL DEFAULT '{}')`,
  `CREATE INDEX assignments_child ON assignments(child_id)`,
  `CREATE INDEX assignments_boat ON assignments(boat_id)`,
  `CREATE INDEX guardians_guardian ON guardians(guardian_id)`,
  `CREATE INDEX events_group ON events(group_id, starts_at)`,
  `CREATE INDEX people_group ON people(group_id)`,
  `CREATE INDEX workshop_boat ON workshop(boat_id)`,
  `CREATE INDEX photos_boat ON photos(boat_id)`,
  `CREATE INDEX sessions_user ON sessions(user_id)`,
  // Startdaten wie bisher: vier Gruppen, 13 Optis mit je neun Teilen, keine Personen.
  `INSERT INTO settings (id) VALUES (1)`,
  `INSERT INTO groups (id, name) VALUES (${uuid}, 'ILCA'), (${uuid}, 'Opti A'), (${uuid}, 'Opti B'), (${uuid}, 'Opti C')`,
  // json_each statt UNION ALL: D1 begrenzt die Zahl der Glieder in Compound-SELECTs.
  `INSERT INTO boats (id, number, name, season) SELECT ${uuid}, n.value, 'Opti ' || n.value, ?1 FROM json_each('${JSON.stringify(Array.from({ length: 13 }, (_, i) => i + 1))}') n`,
  `INSERT INTO parts (id, boat_id, name) SELECT ${uuid}, b.id, p.value FROM boats b CROSS JOIN json_each('${JSON.stringify(partNames)}') p`,
  `INSERT INTO winter_teams (id) SELECT id FROM boats`,
];

const migrations: { version: number; statements: string[] }[] = [
  { version: 1, statements: initial },
  {
    version: 2,
    statements: [
      `ALTER TABLE boats ADD COLUMN sail_number TEXT NOT NULL DEFAULT '' CHECK (
        sail_number = '' OR (
          length(sail_number) IN (9, 10)
          AND substr(sail_number, 1, 4) = 'GER '
          AND substr(sail_number, 5) NOT GLOB '*[^0-9]*'
        )
      )`,
    ],
  },
  {
    version: 3,
    statements: [
      `ALTER TABLE sessions ADD COLUMN purpose TEXT NOT NULL DEFAULT 'full' CHECK (purpose IN ('full', 'password'))`,
      `CREATE TRIGGER auth_token_once BEFORE UPDATE OF used_at ON auth_tokens WHEN OLD.used_at IS NOT NULL BEGIN SELECT RAISE(ABORT, 'TOKEN_ALREADY_USED'); END`,
      `CREATE TABLE admin_initialization (id INTEGER PRIMARY KEY CHECK(id=1), created_at TEXT NOT NULL)`,
    ],
  },
  {version: 4, statements: [
    `CREATE TABLE regattas (id TEXT PRIMARY KEY, title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 120), sailed_on TEXT NOT NULL, location TEXT NOT NULL DEFAULT '', group_id TEXT NOT NULL REFERENCES groups(id), report TEXT NOT NULL DEFAULT '', result TEXT NOT NULL DEFAULT '')`,
    `CREATE TABLE media (id TEXT PRIMARY KEY, boat_id TEXT REFERENCES boats(id) ON DELETE CASCADE, person_id TEXT REFERENCES people(id) ON DELETE CASCADE, regatta_id TEXT REFERENCES regattas(id) ON DELETE CASCADE, caption TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), CHECK ((boat_id IS NOT NULL) + (person_id IS NOT NULL) + (regatta_id IS NOT NULL) = 1))`,
    `CREATE INDEX media_boat ON media(boat_id)`,
    `CREATE INDEX media_person ON media(person_id)`,
    `CREATE INDEX media_regatta ON media(regatta_id)`,
  ]},
  {version:5,statements:[
    `CREATE TABLE boat_types (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE CHECK(length(trim(name)) BETWEEN 1 AND 80), parts TEXT NOT NULL DEFAULT '["Rumpf","Segel","Mast","Baum","Schwert","Ruder","Leinen"]')`,
    `INSERT INTO boat_types(id,name,parts) VALUES ('opti','Opti','["Rumpf","Segel","Mast","Baum","Spriet","Schwert","Ruder und Pinne","Leinen","Kleinteile"]'),('ilca','ILCA','["Rumpf","Segel","Mastunterteil","Mastoberteil","Baum","Schwert","Ruder und Pinne","Leinen","Kleinteile"]')`,
    `ALTER TABLE boats ADD COLUMN type_id TEXT REFERENCES boat_types(id)`,
    `UPDATE boats SET type_id='opti'`,
    `ALTER TABLE people ADD COLUMN first_name TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE people ADD COLUMN last_name TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE people ADD COLUMN member_only INTEGER NOT NULL DEFAULT 0 CHECK(member_only IN (0,1))`,
    `UPDATE people SET first_name=CASE WHEN instr(trim(name),' ')>0 THEN substr(trim(name),1,instr(trim(name),' ')-1) ELSE trim(name) END, last_name=CASE WHEN instr(trim(name),' ')>0 THEN ltrim(substr(trim(name),instr(trim(name),' ')+1)) ELSE '' END`,
    `INSERT INTO people(id,name,kind,email,member_only) SELECT 'account-' || u.id,u.email,'guardian',u.email,1 FROM users u JOIN profiles p ON p.id=u.id WHERE p.person_id IS NULL AND p.role IN ('admin','youth')`,
    `UPDATE profiles SET person_id='account-' || id WHERE person_id IS NULL AND role IN ('admin','youth')`,
    `CREATE TABLE training_registrations (id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, child_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, status TEXT NOT NULL CHECK(status IN ('registered','cancelled')), registered_by TEXT REFERENCES users(id) ON DELETE SET NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(event_id,child_id))`,
    `CREATE INDEX training_registrations_event ON training_registrations(event_id)`,
    `CREATE INDEX training_registrations_child ON training_registrations(child_id)`,
  ]},

  {version:6,statements:[
    `CREATE TABLE oauth_clients(id TEXT PRIMARY KEY,name TEXT NOT NULL,redirect_uris TEXT NOT NULL)`,
    `CREATE TABLE oauth_requests(id TEXT PRIMARY KEY,client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,redirect_uri TEXT NOT NULL,challenge TEXT NOT NULL,state TEXT NOT NULL,scope TEXT NOT NULL,resource TEXT NOT NULL,expires_at INTEGER NOT NULL)`,
    `CREATE TABLE oauth_codes(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,redirect_uri TEXT NOT NULL,challenge TEXT NOT NULL,scope TEXT NOT NULL,resource TEXT NOT NULL,expires_at INTEGER NOT NULL,used_at INTEGER)`,
    `CREATE TABLE oauth_access(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,scope TEXT NOT NULL,resource TEXT NOT NULL,grant_id TEXT NOT NULL,expires_at INTEGER NOT NULL)`,
    `CREATE TABLE oauth_refresh(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,scope TEXT NOT NULL,resource TEXT NOT NULL,grant_id TEXT NOT NULL,expires_at INTEGER NOT NULL)`,
    `CREATE INDEX oauth_access_user ON oauth_access(user_id,grant_id)`,
    `CREATE INDEX oauth_refresh_user ON oauth_refresh(user_id,grant_id)`,
  ]},

  {version:7,statements:[
    `CREATE TABLE shopping_items(id TEXT PRIMARY KEY,boat_id TEXT REFERENCES boats(id) ON DELETE SET NULL,title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160),quantity TEXT NOT NULL DEFAULT '1' CHECK(length(quantity) BETWEEN 1 AND 60),note TEXT NOT NULL DEFAULT '',supplier TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'needed' CHECK(status IN ('needed','ordered','delivered')),created_by TEXT REFERENCES users(id) ON DELETE SET NULL,created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),ordered_at TEXT,delivered_at TEXT)`,
    `CREATE INDEX shopping_items_status ON shopping_items(status,boat_id)`,
    `CREATE INDEX shopping_items_creator ON shopping_items(created_by)`,
  ]},

  {version:8,statements:[
    `ALTER TABLE events ADD COLUMN status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','cancelled'))`,
    `ALTER TABLE events ADD COLUMN revision INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE events ADD COLUMN cancellation_reason TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE events ADD COLUMN cancelled_at TEXT`,
    `CREATE TABLE training_attendance(id TEXT PRIMARY KEY,event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,child_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,status TEXT NOT NULL CHECK(status IN ('present','absent','excused')),recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),UNIQUE(event_id,child_id))`,
    `CREATE INDEX attendance_event ON training_attendance(event_id)`,
    `CREATE TABLE notifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,event_id TEXT REFERENCES events(id) ON DELETE SET NULL,event_revision INTEGER NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('event_cancelled','event_reinstated')),title TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT,UNIQUE(user_id,event_id,event_revision))`,
    `CREATE INDEX notifications_user ON notifications(user_id,created_at)`,
    `CREATE TABLE mail_outbox(id TEXT PRIMARY KEY,notification_id TEXT NOT NULL UNIQUE REFERENCES notifications(id) ON DELETE CASCADE,state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','sent','failed','skipped')),attempts INTEGER NOT NULL DEFAULT 0,next_attempt_at INTEGER NOT NULL DEFAULT 0,lease_until INTEGER NOT NULL DEFAULT 0,claim TEXT,sent_at TEXT,last_error TEXT,provider_id TEXT,first_attempt_at INTEGER)`,
    `CREATE INDEX outbox_due ON mail_outbox(state,next_attempt_at)`,
  ]},

  {version:9,statements:[
    `CREATE TABLE group_invites(id TEXT PRIMARY KEY, label TEXT NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 100), token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, created_by TEXT REFERENCES users(id) ON DELETE SET NULL, disabled_at TEXT, disabled_by TEXT REFERENCES users(id) ON DELETE SET NULL)`,
    `CREATE TABLE group_invite_signups(id TEXT PRIMARY KEY, invite_id TEXT NOT NULL REFERENCES group_invites(id), user_id TEXT UNIQUE REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL)`,
    `CREATE INDEX group_invite_signups_invite ON group_invite_signups(invite_id,created_at)`,
  ]},

];

let ready: Promise<void> | null = null;
// Einmal pro Worker-Instanz pruefen; schlaegt es fehl, beim naechsten Aufruf erneut.
export function ensureSchema(db: D1Database) {
  ready ??= migrate(db).catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}
export function resetSchemaCache() {
  ready = null;
}

async function migrate(db: D1Database) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)",
    )
    .run();
  const done = new Set(
    (await db.prepare("SELECT version FROM schema_migrations").all()).results.map(
      (r) => Number(r.version),
    ),
  );
  for (const m of migrations) {
    if (done.has(m.version)) continue;
    // Der Eintrag in schema_migrations steht zuerst: laeuft eine zweite Instanz
    // gleichzeitig los, scheitert ihr Batch daran und wird komplett zurueckgerollt.
    const statements = [
      db
        .prepare(
          "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
        )
        .bind(m.version, new Date().toISOString()),
      ...m.statements.map((sql) =>
        sql.includes("?1")
          ? db.prepare(sql).bind(berlinYear())
          : db.prepare(sql),
      ),
    ];
    try {
      await db.batch(statements);
    } catch (e) {
      const applied = await db
        .prepare("SELECT 1 AS ok FROM schema_migrations WHERE version = ?1")
        .bind(m.version)
        .first();
      if (!applied) throw e;
    }
  }
}
