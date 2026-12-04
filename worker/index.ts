// Cloudflare Worker: liefert die App aus (statische Assets) und beantwortet /api/*.
// Ersetzt Supabase (Anmeldung, Datenbank, Fotospeicher, Admin-Function).
// Daten liegen in D1, Fotos verkleinert als BLOB ebenfalls in D1.
import { changeEventStatus, recordAttendance } from './training.ts';
import {drainOutbox,operationsStatus,sendClubMail} from './outbox.ts';
import { chatRoutes, type ChatUser } from "./chat.ts";
import { ensureSchema } from "./schema.ts";
import { normalizeSailNumber } from "../src/boats.ts";
import { emailAddress, mailConfig, sendPasswordReset } from "./mail.ts";
import { Policy, berlinToday, type Data } from "./policy.ts";
import {
  SESSION_DAYS,
  SESSION_COOKIE,
  clearCookie,
  equalStrings,
  hashPassword,
  passwordProblem,
  randomToken,
  readCookie,
  sessionCookie,
  sha256,
  verifyPassword,
} from "./auth.ts";
import { canInvite, canManageAccount, roles } from "./permissions.ts";
import {
  HttpError,
  type D1Database,
  type D1PreparedStatement,
  type Env,
  type ExecutionContext,
  type Role,
  type Row,
} from "./types.ts";

const TABLES = [
  "notifications", "training_attendance", "boat_types", "training_registrations", "shopping_items",
  "regattas", "media",
  "groups",
  "people",
  "guardians",
  "trainer_groups",
  "boats",
  "assignments",
  "parts",
  "workshop",
  "photos",
  "events",
  "settings",
];
const SELECT: Record<string, string> = {
  boats: "SELECT id, number, name, sail_number, location, season, type_id FROM boats ORDER BY number",
  media: "SELECT id, boat_id, person_id, regatta_id, caption, created_at FROM media ORDER BY created_at DESC, id",
  photos:
    "SELECT id, boat_id, workshop_id, part_id, path, created_at FROM photos ORDER BY created_at",
  guardians: "SELECT * FROM guardians ORDER BY child_id, guardian_id",
  trainer_groups: "SELECT * FROM trainer_groups ORDER BY trainer_id, group_id",
};
const INVITE_DAYS = 7;
const RECOVERY_HOURS = 1;
const MAX_PHOTO = 1_500_000; // D1 erlaubt bis 2 MB pro Zeile; die App verkleinert vorher
const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

type User = {
  uid: string;
  email: string;
  sessionId: string;
  passwordOnly: boolean;
  role: Role | null; // nur bei aktivem Profil
  profile: Row | null;
};

export default {
  async scheduled(_controller: unknown,env:Env,context:ExecutionContext) {
    await ensureSchema(env.DB);
    context.waitUntil(drainOutbox(env));
  },
  async fetch(request: Request, env: Env, context?: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/") && !url.pathname.startsWith("/oauth/") && !url.pathname.startsWith("/.well-known/") && url.pathname !== "/mcp") return env.ASSETS.fetch(request);
    // Betriebscheck ohne Daten: ist D1 angebunden, lief die Einrichtung durch?
    if (url.pathname === "/api/health") {
      if (!env.DB) return json({ ok: false, error: "D1-Binding DB fehlt" }, 500);
      try {
        await ensureSchema(env.DB);
        return json({ ok: true });
      } catch (e) {
        return json({ ok: false, error: String((e as Error)?.message || e) }, 500);
      }
    }
    try {
      await ensureSchema(env.DB);
      const chat = await chatRoutes(request,env,{
        session:async r=>{const u=await currentUser(r,env.DB);return u?.role&&!u.passwordOnly?{uid:u.uid,email:u.email,role:u.role}:null},
        user:async id=>{const u=await chatUser(env.DB,id);return u?{uid:u.uid,email:u.email,role:u.role!}:null},
        login:async(email,password)=>{
          email=email.trim().toLowerCase();const key="login:"+email;await checkRate(env.DB,key);
          const row=await env.DB.prepare("SELECT id,pw_hash FROM users WHERE email=?1").bind(email).first();
          if(!await verifyPassword(password,row?.pw_hash)||!row){await failed(env.DB,key);throw new HttpError(401,"E-Mail oder Passwort ist falsch.");}
          const u=await chatUser(env.DB,row.id);if(!u)throw new HttpError(403,"Dein Zugang ist nicht aktiv.");
          await env.DB.prepare("DELETE FROM login_failures WHERE key=?1").bind(key).run();
          return {uid:u.uid,email:u.email,role:u.role!};
        },
        call:(u,name,args)=>chatAction(env.DB,u,name,args,url.origin),
      });
      if(chat)return chat;
      return await handle(request, env, url, context);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      const message = friendly(e);
      if (!message) console.error(e);
      return json(
        { error: message || "Anfrage fehlgeschlagen" },
        message ? 400 : 500,
      );
    }
  },
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}
// Datenbankfehler in verstaendliche Meldungen uebersetzen.
function friendly(e: unknown) {
  const m = String((e as Error)?.message || e);
  if (/TOKEN_ALREADY_USED/.test(m)) return "Der Link wurde bereits verwendet. Bitte fordere einen neuen an.";
  if (/UNIQUE constraint failed: boats\.number/.test(m))
    return "Diese Bootsnummer ist schon vergeben.";
  if (/UNIQUE constraint failed: groups\.name/.test(m))
    return "Eine Gruppe mit diesem Namen gibt es schon.";
  if (/UNIQUE constraint failed: workshop\.part_id/.test(m))
    return "Für dieses Teil gibt es schon eine offene Werkstattarbeit.";
  if (/UNIQUE constraint failed/.test(m)) return "Diesen Eintrag gibt es schon.";
  if (/FOREIGN KEY constraint failed/.test(m))
    return "Der Eintrag hängt mit anderen Daten zusammen (z. B. Personen, Terminen oder Untergruppen) und kann so nicht gespeichert oder gelöscht werden.";
  if (/CHECK constraint failed|NOT NULL constraint failed/.test(m))
    return "Bitte die Eingaben prüfen.";
  return "";
}
const uuid = () => crypto.randomUUID();
const nowSec = () => Math.floor(Date.now() / 1000);

async function body(request: Request): Promise<Row> {
  if (!(request.headers.get("Content-Type") || "").includes("application/json"))
    throw new HttpError(415, "JSON erwartet");
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b))
    throw new HttpError(400, "Ungültige Anfrage");
  return b as Row;
}

function fromDb(table: string, row: Row): Row {
  if (table === "people") return {...row, kind:row.member_only ? "member" : row.kind};
  if (table === "boat_types") return {...row,parts:JSON.parse(row.parts)};
  if (table === "workshop") return { ...row, done: !!row.done };
  if (table === "settings") return { ...row, id: true };
  return row;
}

async function loadAll(db: D1Database): Promise<Data> {
  const results = await db.batch(
    TABLES.map((t) =>
      db.prepare(SELECT[t] || `SELECT * FROM ${t} ORDER BY id`),
    ),
  );
  return Object.fromEntries(
    TABLES.map((t, i) => [t, results[i].results.map((r) => fromDb(t, r))]),
  );
}

async function currentUser(request: Request, db: D1Database): Promise<User | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const sessionId = await sha256(token);
  const row = await db
    .prepare(
      `SELECT s.expires_at, s.purpose, u.id AS uid, u.email, p.id AS pid, p.role, p.active, p.person_id
       FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN profiles p ON p.id = u.id
       WHERE s.id = ?1`,
    )
    .bind(sessionId)
    .first();
  if (!row || Number(row.expires_at) < nowSec()) return null;
  const profile = row.pid
    ? {
        id: row.pid,
        role: row.role,
        active: !!row.active,
        person_id: row.person_id,
      }
    : null;
  if (profile?.active && row.purpose !== "password" && !profile.person_id && ["admin","youth"].includes(profile.role)) {
    profile.person_id=await ensureMemberPerson(db,row.uid,row.email);
  }
  return {
    uid: row.uid,
    email: row.email,
    sessionId,
    passwordOnly: row.purpose === "password",
    role: profile?.active ? (profile.role as Role) : null,
    profile,
  };
}
function requireUser(user: User | null): User {
  if (!user) throw new HttpError(401, "Bitte anmelden.");
  return user;
}
function requireRole(user: User | null): User & { role: Role } {
  const u = requireUser(user);
  if (u.passwordOnly) throw new HttpError(403, "Bitte zuerst dein neues Passwort festlegen.");
  if (!u.role)
    throw new HttpError(
      403,
      "Dein Zugang ist noch nicht freigeschaltet oder wurde deaktiviert.",
    );
  return u as User & { role: Role };
}
function policyFor(user: User, data: Data) {
  return new Policy(
    {
      uid: user.uid,
      role: user.role,
      person: (user.role && user.profile?.person_id) || null,
      today: berlinToday(),
    },
    data,
  );
}

async function createSession(db: D1Database, userId: string) {
  const token = randomToken();
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at < ?1").bind(nowSec()),
    db
      .prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?1, ?2, ?3)")
      .bind(await sha256(token), userId, nowSec() + SESSION_DAYS * 86400),
  ]);
  return token;
}

// Hoechstens 10 Fehlversuche je Schluessel in 15 Minuten.
async function checkRate(db: D1Database, key: string, limit = 10) {
  const row = await db
    .prepare("SELECT count, first_at FROM login_failures WHERE key = ?1")
    .bind(key)
    .first();
  if (row && nowSec() - Number(row.first_at) < 900 && Number(row.count) >= limit)
    throw new HttpError(
      429,
      "Zu viele Versuche. Bitte in 15 Minuten erneut probieren.",
    );
}
async function failed(db: D1Database, key: string) {
  await db
    .prepare(
      `INSERT INTO login_failures (key, count, first_at) VALUES (?1, 1, ?2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN ?2 - first_at >= 900 THEN 1 ELSE count + 1 END,
         first_at = CASE WHEN ?2 - first_at >= 900 THEN ?2 ELSE first_at END`,
    )
    .bind(key, nowSec())
    .run();
}

async function tokenLink(
  db: D1Database,
  origin: string,
  userId: string,
  kind: "invite" | "recovery",
) {
  const token = randomToken();
  const ttl = kind === "invite" ? INVITE_DAYS * 86400 : RECOVERY_HOURS * 3600;
  return {
    link: `${origin}/?konto=1&token_hash=${token}&type=${kind}`,
    statements: [
      db
        .prepare("DELETE FROM auth_tokens WHERE user_id = ?1 AND used_at IS NULL")
        .bind(userId),
      db
        .prepare(
          "INSERT INTO auth_tokens (id, user_id, kind, expires_at) VALUES (?1, ?2, ?3, ?4)",
        )
        .bind(await sha256(token), userId, kind, nowSec() + ttl),
    ],
  };
}

async function handle(request: Request, env: Env, url: URL, context?: ExecutionContext): Promise<Response> {
  const db = env.DB;
  const { pathname: path } = url;
  const method = request.method;
  // Schreibende Anfragen nur von der eigenen Seite (zusaetzlich zu SameSite=Strict).
  if (method !== "GET" && method !== "HEAD" && request.headers.get("Origin") !== url.origin)
    throw new HttpError(403, "Nicht erlaubt");

  if (path === "/api/session" && method === "GET") {
    const user = await currentUser(request, db);
    return json({
      user: user ? { id: user.uid, email: user.email } : null,
      profile: user?.profile || null,
      passwordRequired: user?.passwordOnly || false,
    });
  }
  if (path === "/api/auth/group-signup" && method === "POST") {
    return groupSignup(db, request, await body(request));
  }
  if (path === "/api/auth/login" && method === "POST") {
    const b = await body(request);
    const email = String(b.email || "").trim().toLowerCase();
    const key = "login:" + email;
    await checkRate(db, key);
    const user = await db
      .prepare("SELECT id, pw_hash FROM users WHERE email = ?1")
      .bind(email)
      .first();
    const ok = await verifyPassword(String(b.password || ""), user?.pw_hash ?? null);
    if (!ok || !user) {
      await failed(db, key);
      throw new HttpError(401, "E-Mail oder Passwort ist falsch.");
    }
    await db.prepare("DELETE FROM login_failures WHERE key = ?1").bind(key).run();
    const token = await createSession(db, user.id);
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(token) });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    const user = await currentUser(request, db);
    if (user)
      await db.prepare("DELETE FROM sessions WHERE id = ?1").bind(user.sessionId).run();
    return json({ ok: true }, 200, { "Set-Cookie": clearCookie() });
  }
  if (path === "/api/auth/verify" && method === "POST") {
    const b = await body(request);
    const kind = b.type === "recovery" ? "recovery" : "invite";
    const row = await db
      .prepare("SELECT t.* FROM auth_tokens t JOIN profiles p ON p.id=t.user_id WHERE t.id = ?1 AND t.kind = ?2 AND p.active=1")
      .bind(await sha256(String(b.token || "")), kind)
      .first();
    if (!row || row.used_at || Number(row.expires_at) < nowSec())
      throw new HttpError(
        400,
        "Der Link ist abgelaufen oder wurde bereits benutzt. Bitte bei einem Admin einen neuen anfordern.",
      );
    const token = randomToken();
    await db.batch([
      db.prepare("UPDATE auth_tokens SET used_at = ?1 WHERE id = ?2").bind(nowSec(), row.id),
      db
        .prepare("INSERT INTO sessions (id, user_id, expires_at, purpose) VALUES (?1, ?2, ?3, 'password')")
        .bind(await sha256(token), row.user_id, nowSec() + 15 * 60),
    ]);
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(token) });
  }
  if (path === "/api/auth/password" && method === "POST") {
    const user = requireUser(await currentUser(request, db));
    if (!user.profile?.active) throw new HttpError(403, "Dein Konto ist deaktiviert.");
    const b = await body(request);
    const problem = passwordProblem(b.password);
    if (problem) throw new HttpError(400, problem);
    await db.batch([
      db
        .prepare(
          "UPDATE users SET pw_hash = ?1, confirmed_at = COALESCE(confirmed_at, ?2) WHERE id = ?3",
        )
        .bind(await hashPassword(b.password), new Date().toISOString(), user.uid),
      // Andere Geraete abmelden, die aktuelle Sitzung bleibt.
      db
        .prepare("DELETE FROM sessions WHERE user_id = ?1 AND id <> ?2")
        .bind(user.uid, user.sessionId),
      db.prepare("UPDATE sessions SET purpose='full', expires_at=?1 WHERE id=?2").bind(nowSec() + SESSION_DAYS * 86400, user.sessionId),
      db.prepare("DELETE FROM auth_tokens WHERE user_id=?1").bind(user.uid),
      db.prepare("DELETE FROM oauth_access WHERE user_id=?1").bind(user.uid),
      db.prepare("DELETE FROM oauth_refresh WHERE user_id=?1").bind(user.uid),
    ]);
    return json({ ok: true });
  }
  if (path === "/api/auth/recover" && method === "POST") {
    const b = await body(request);
    const email = emailAddress(b.email);
    if (!email) throw new HttpError(400, "Bitte deine persönliche E-Mail-Adresse eingeben.");
    const config = mailConfig(env);
    if (!config) throw new HttpError(503, "Der E-Mailversand ist noch nicht eingerichtet. Bitte wende dich an die Jugendleitung.");
    const keys = ["recover-email:" + await sha256(email)];
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) keys.push("recover-ip:" + await sha256(ip));
    for (const [index, key] of keys.entries()) {
      await checkRate(db, key, index === 0 ? 5 : 20);
      await failed(db, key);
    }
    // The response never reveals whether an active account exists. Delivery is
    // background work on Cloudflare; failures are logged without addresses/tokens.
    const delivery = (async () => {
      const account = await db.prepare("SELECT u.id FROM users u JOIN profiles p ON p.id=u.id WHERE u.email=?1 COLLATE NOCASE AND p.active=1").bind(email).first();
      if (!account) return;
      const token = randomToken();
      await db.prepare("INSERT INTO auth_tokens(id,user_id,kind,expires_at) VALUES (?1,?2,'recovery',?3)")
        .bind(await sha256(token), account.id, nowSec() + RECOVERY_HOURS * 3600).run();
      await sendPasswordReset(env, email, `${config.origin}/?konto=1&token_hash=${token}&type=recovery`);
    })().catch((error) => {
      const reason = /^MAIL_PROVIDER_\d+$/.test(error?.message) ? error.message : "MAIL_DELIVERY_FAILED";
      console.error("Passwort-E-Mail konnte nicht zugestellt werden:", reason);
    });
    if (context) context.waitUntil(delivery); else await delivery;
    return json({ ok: true, message: "Falls ein aktives Konto zu dieser Adresse besteht, erhältst du eine E-Mail mit einem Link. Prüfe bitte auch deinen Spam-Ordner." });
  }

  // Operator-only first account for a new installation. Existing administrators
  // are never replaced, and no default username/password can create an account.
  if (path === "/api/admin/initialize" && method === "POST") {
    const b = await body(request);
    const secret = env.INITIAL_ADMIN_SECRET || "";
    const email = emailAddress(env.INITIAL_ADMIN_EMAIL);
    if (secret.length < 32 || !email || !equalStrings(String(b.secret || ""), secret))
      throw new HttpError(403, "Nicht erlaubt");
    const config = mailConfig(env);
    if (!config) throw new HttpError(503, "Bitte zuerst den E-Mailversand einrichten.");
    if (await db.prepare("SELECT 1 FROM profiles WHERE role='admin' AND active=1").first())
      throw new HttpError(409, "Es gibt bereits einen aktiven Admin. Bitte dessen Einladung oder Passwort-Wiederherstellung verwenden.");
    const id = uuid();
    const link = await tokenLink(db, config.origin, id, "recovery");
    await db.batch([
      db.prepare("INSERT INTO admin_initialization(id,created_at) VALUES (1,?1)").bind(new Date().toISOString()),
      db.prepare("INSERT INTO users(id,email) VALUES (?1,?2)").bind(id,email),
      db.prepare("INSERT INTO profiles(id,role,active) VALUES (?1,'admin',1)").bind(id),
      ...link.statements,
    ]);
    try { await sendPasswordReset(env,email,link.link); }
    catch { throw new HttpError(503,"Das Konto ist angelegt, die E-Mail konnte nicht zugestellt werden. Mailkonfiguration prüfen und anschließend Passwort vergessen verwenden."); }
    return json({ok:true,message:"Das persönliche Admin-Konto wurde angelegt. Der Passwort-Link wurde per E-Mail versendet."});
  }

  if (path === "/api/data" && method === "GET") {
    const user = requireRole(await currentUser(request, db));
    return json(policyFor(user, await loadAll(db)).visible());
  }
  if (path === "/api/write" && method === "POST") {
    const user = requireRole(await currentUser(request, db));
    return json(await write(db, user, await body(request)));
  }
  if (path === "/api/delete" && method === "POST") {
    const user = requireRole(await currentUser(request, db));
    return json(await remove(db, user, await body(request)));
  }
  if (path === "/api/person" && method === "POST") {
    const user = requireRole(await currentUser(request, db));
    return json(await savePerson(db, user, await body(request)));
  }
  if (path === "/api/chat/connections" && (method === "GET" || method === "POST")) {
    const user=requireRole(await currentUser(request,db));
    if(method==="POST") {
      const b=await body(request);
      await db.batch([db.prepare("DELETE FROM oauth_access WHERE user_id=?1 AND grant_id=?2").bind(user.uid,String(b.grant_id||"")),db.prepare("DELETE FROM oauth_refresh WHERE user_id=?1 AND grant_id=?2").bind(user.uid,String(b.grant_id||""))]);
    }
    const rows=await db.prepare("SELECT t.grant_id,c.name,MAX(t.expires_at) AS expires_at FROM oauth_refresh t JOIN oauth_clients c ON c.id=t.client_id WHERE t.user_id=?1 AND t.expires_at>?2 GROUP BY t.grant_id,c.name").bind(user.uid,nowSec()).all();
    return json({connections:rows.results,plugin_url:env.CHATGPT_PLUGIN_URL||null});
  }
  if (path === "/api/profile" && (method === "GET" || method === "POST")) {
    const user = requireRole(await currentUser(request, db));
    if (!user.profile?.person_id) throw new HttpError(409,"Bitte dein Konto durch einen Admin mit einer Person verknüpfen lassen.");
    if (method === "POST") {
      const b=await body(request),first=String(b.first_name||"").trim(),last=String(b.last_name||"").trim(),phone=String(b.phone||"").trim();
      if (!first || !last || first.length>60 || last.length>60 || first.length+last.length+1>120 || phone.length>60) fail("Bitte Vorname, Nachname und eine gültige Telefonnummer eingeben.");
      await db.prepare("UPDATE people SET first_name=?1,last_name=?2,name=?3,phone=?4 WHERE id=?5").bind(first,last,first+" "+last,phone,user.profile.person_id).run();
    }
    const person=await db.prepare("SELECT * FROM people WHERE id=?1").bind(user.profile.person_id).first();
    return json({person:person?fromDb("people",person):null});
  }
  if(path==="/api/events/status"&&method==="POST"){
    const user=requireRole(await currentUser(request,db));
    const result=await changeEventStatus(db,user,await loadAll(db),await body(request));
    if(context)context.waitUntil(drainOutbox(env));else await drainOutbox(env);
    return json(result);
  }
  if(path==="/api/training-attendance"&&method==="POST"){
    const user=requireRole(await currentUser(request,db));
    return json(await recordAttendance(db,user,await loadAll(db),await body(request)));
  }
  if(path==="/api/notifications/read"&&method==="POST"){
    const user=requireRole(await currentUser(request,db)),b=await body(request);
    if(b.all===true)await db.prepare("UPDATE notifications SET read_at=?1 WHERE user_id=?2 AND read_at IS NULL").bind(new Date().toISOString(),user.uid).run();
    else{
      const changed=await db.prepare("UPDATE notifications SET read_at=COALESCE(read_at,?1) WHERE id=?2 AND user_id=?3").bind(new Date().toISOString(),String(b.id||""),user.uid).run();
      if(!changed.meta?.changes)throw new HttpError(404,"Hinweis nicht gefunden.");
    }
    return json({ok:true});
  }
  if(path==="/api/operations"&&(method==="GET"||method==="POST")){
    const user=requireRole(await currentUser(request,db));
    if(user.role!=="admin")throw new HttpError(403,"Nur für Admins");
    if(method==="POST"){
      const b=await body(request);
      if(b.action==="test_mail"){
        if(!mailConfig(env))throw new HttpError(503,"Bitte zuerst Resend-Schlüssel, verifizierten Absender und App-Adresse einrichten.");
        const recipient=emailAddress(user.email);if(!recipient)fail("Dein Konto hat keine gültige E-Mail-Adresse.");
        try{await sendClubMail(env,recipient!,"RMDSC Jugend: Test-E-Mail","Der Maildienst deiner RMDSC-App ist erreichbar. Bitte bestätige durch Lesen dieser E-Mail, dass sie auch in deinem Postfach angekommen ist.");}
        catch{throw new HttpError(502,"Der Maildienst hat die Test-E-Mail nicht angenommen. Bitte Schlüssel und verifizierte Absenderdomain in Resend prüfen.");}
        return json({ok:true,message:"Der Maildienst hat die Test-E-Mail angenommen. Bitte dein Postfach prüfen."});
      }
      if(b.action!=="retry_mail")fail("Unbekannte Aktion.");
      const cutoff=nowSec()-23*3600;
      await db.prepare("UPDATE mail_outbox SET state='pending',next_attempt_at=0,attempts=0 WHERE state='failed' AND (first_attempt_at IS NULL OR first_attempt_at>?1)").bind(cutoff).run();
      if(context)context.waitUntil(drainOutbox(env));else await drainOutbox(env);
    }
    return json(await operationsStatus(env));
  }
  if (path === "/api/training-registration" && method === "POST") {
    const user=requireRole(await currentUser(request,db));
    return json(await registerTraining(db,user,await body(request)));
  }
  if (path === "/api/admin" && method === "POST") {
    const user = requireRole(await currentUser(request, db));
    return json(await adminAction(db, user, await body(request), url.origin));
  }
  if (path === "/api/photos" && method === "POST") {
    const user = requireRole(await currentUser(request, db));
    return json(await uploadPhoto(db, user, request, url));
  }
  const photo = path.match(/^\/api\/photos\/([0-9a-f-]{36})$/);
  if (photo && method === "GET") {
    const user = requireRole(await currentUser(request, db));
    return photoFile(db, user, photo[1]);
  }
  if (photo && method === "DELETE") {
    const user = requireRole(await currentUser(request, db));
    if (!policyFor(user, {}).manager) throw new HttpError(403, "Keine Berechtigung");
    await db.prepare("DELETE FROM photos WHERE id = ?1").bind(photo[1]).run();
    return json({ ok: true });
  }
  if (path === "/api/media" && method === "POST") {
    const user = requireRole(await currentUser(request, db));
    const data = await loadAll(db), policy = policyFor(user, data);
    if (!policy.manager) throw new HttpError(403, "Keine Berechtigung");
    const boat = url.searchParams.get("boat_id"), person = url.searchParams.get("person_id"), regatta = url.searchParams.get("regatta_id");
    if ([boat, person, regatta].filter(Boolean).length !== 1 ||
        (boat && !data.boats.some(r => r.id === boat)) ||
        (person && !data.people.some(r => r.id === person && r.kind === "child")) ||
        (regatta && !data.regattas.some(r => r.id === regatta))) fail("Foto-Zuordnung ungültig.");
    if (person && url.searchParams.get("consent") !== "1") fail("Bitte die Einwilligung für das Kinderfoto bestätigen.");
    const mime = request.headers.get("Content-Type") || "";
    if (!PHOTO_TYPES[mime]) fail("Bitte JPEG, PNG oder WebP wählen.");
    const bytes = await request.arrayBuffer(), v = new Uint8Array(bytes);
    if (!v.length || v.length > MAX_PHOTO) throw new HttpError(413, "Foto leer oder zu groß.");
    if (!validPhoto(v, mime)) fail("Die Datei ist kein gültiges Bild.");
    const id = uuid();
    await db.prepare("INSERT INTO media(id,boat_id,person_id,regatta_id,caption,mime,data) VALUES (?1,?2,?3,?4,?5,?6,?7)").bind(id,boat,person,regatta,String(url.searchParams.get("caption") || "").slice(0,300),mime,bytes).run();
    return json({id});
  }
  const media = path.match(/^\/api\/media\/([0-9a-f-]{36})$/);
  if (media && (method === "GET" || method === "DELETE")) {
    const user = requireRole(await currentUser(request, db));
    const data = await loadAll(db), policy = policyFor(user, data), meta = data.media.find(m => m.id === media[1]);
    if (!meta || !policy.canMedia(meta)) throw new HttpError(404, "Foto nicht gefunden.");
    if (method === "DELETE") {
      if (!policy.manager) throw new HttpError(403, "Keine Berechtigung");
      await db.prepare("DELETE FROM media WHERE id=?1").bind(meta.id).run();
      return json({ok:true});
    }
    const row = await db.prepare("SELECT mime,data FROM media WHERE id=?1").bind(meta.id).first();
    return new Response(toBytes(row?.data), {headers:{"Content-Type": row!.mime, "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff", "Content-Security-Policy":"default-src 'none'"}});
  }
  throw new HttpError(404, "Nicht gefunden");
}

// ---------- Schreiben ----------
type Conv = (v: unknown) => unknown;
const str: Conv = (v) => (v == null ? "" : String(v));
const requiredText = (label: string, max: number): Conv => (v) => {
  if (typeof v !== "string" || !v.trim() || v.trim().length > max)
    throw new HttpError(400, label + ": Bitte 1 bis " + max + " sichtbare Zeichen eingeben.");
  return v.trim();
};
const sailNumber: Conv = (v) => {
  const normalized = normalizeSailNumber(v);
  if (normalized === null)
    throw new HttpError(400, "Segelnummer: GER und fünf oder sechs Ziffern eingeben (z. B. GER 12345).");
  return normalized;
};
const ref: Conv = (v) => (v ? String(v) : null);
const int: Conv = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n)) throw new HttpError(400, "Bitte eine ganze Zahl eingeben.");
  return n;
};
const bool: Conv = (v) => {
  if (typeof v !== "boolean") throw new HttpError(400, "Bitte Erledigt als Ja oder Nein auswählen.");
  return v ? 1 : 0;
};
const day: Conv = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v))
    throw new HttpError(400, "Bitte ein gültiges Datum eingeben.");
  const date = new Date(v + "T12:00:00Z");
  if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== v)
    throw new HttpError(400, "Dieses Datum gibt es nicht. Bitte Tag, Monat und Jahr prüfen.");
  return v;
};
const instant: Conv = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.test(v))
    throw new HttpError(400, "Bitte eine gültige Zeit mit Zeitzone eingeben.");
  day(v.slice(0, 10));
  const d = new Date(v);
  if (isNaN(d.getTime())) throw new HttpError(400, "Bitte eine gültige Zeit eingeben.");
  return d.toISOString();
};
const oneOf =
  (...values: string[]): Conv =>
  (v) => {
    if (!values.includes(String(v))) throw new HttpError(400, "Ungültige Auswahl.");
    return String(v);
  };

type Spec = {
  cols: Record<string, Conv>;
  insert: boolean;
  upsert?: boolean; // Update, sonst Insert mit vorgegebener id
  may: (p: Policy, next: Row, prev?: Row) => boolean;
  validate?: (p: Policy, next: Row, prev?: Row) => void;
};
const manager = (p: Policy) => p.manager;
const fail = (m: string) => {
  throw new HttpError(400, m);
};
const SPECS: Record<string, Spec> = {
  shopping_items:{
    cols:{boat_id:ref,title:str,quantity:str,note:str,supplier:str,status:oneOf('needed','ordered','delivered')},insert:true,
    may:(p,n,prev)=>{
      if(p.manager)return true;
      return !!p.ctx.role && (!prev || (prev.created_by===p.ctx.uid && prev.status==='needed')) && (n.status||'needed')==='needed' && (!n.boat_id||p.canBoat(n.boat_id)) && (!prev?.boat_id||p.canBoat(prev.boat_id));
    },
    validate:(p,n)=>{
      if(!String(n.title||'').trim()||String(n.title).length>160)fail('Bitte einen Einkaufstitel mit maximal 160 Zeichen eingeben.');
      if(n.quantity!==undefined&&(!String(n.quantity).trim()||String(n.quantity).length>60))fail('Bitte eine Menge mit maximal 60 Zeichen eingeben.');
      if(String(n.note||'').length>2000||String(n.supplier||'').length>200)fail('Notiz oder Lieferant ist zu lang.');
      if(n.boat_id&&!p.data.boats.some(b=>b.id===n.boat_id))fail('Boot nicht gefunden.');
    },
  },
  boat_types: {
    cols:{name:str,parts:v=>{
      if (!Array.isArray(v)||!v.length||v.length>30||v.some(x=>typeof x!=="string"||!x.trim()||x.length>80)) fail("Bitte 1 bis 30 Teilebezeichnungen angeben.");
      return JSON.stringify([...new Set((v as string[]).map(x=>x.trim()))]);
    }},insert:true,may:manager,
    validate:(_p,n)=>{if(!String(n.name||"").trim()||String(n.name).length>80)fail("Bitte einen Bootstyp mit maximal 80 Zeichen angeben.");},
  },
  regattas: {
    cols: {title:str, sailed_on:day, location:str, group_id:ref, report:str, result:str}, insert:true, may:manager,
    validate: (p,n) => {
      if (!String(n.title || "").trim() || String(n.title).length > 120) fail("Bitte einen Titel mit maximal 120 Zeichen eingeben.");
      if (String(n.report || "").length > 10000 || String(n.result || "").length > 1000) fail("Der Bericht ist zu lang.");
      if (!p.data.groups.some(g=>g.id===n.group_id)) fail("Bitte eine Gruppe wählen.");
      const date = new Date(n.sailed_on + "T12:00:00Z");
      if (isNaN(date.getTime()) || date.toISOString().slice(0,10) !== n.sailed_on) fail("Bitte ein gültiges Datum wählen.");
    },
  },
  groups: {
    cols: { name: requiredText("Gruppenname", 80), parent_id: ref },
    insert: true,
    may: manager,
    validate: (p, n) => {
      if (n.parent_id && (n.parent_id === n.id || p.ancestors(n.parent_id).has(n.id)))
        fail("Gruppen dürfen keinen Kreis bilden.");
    },
  },
  boats: {
    cols: { number: int, name: requiredText("Bootsname", 80), sail_number: sailNumber, location: str, season: int, type_id:ref },
    insert: true,
    may: manager,    validate:(p,n,prev)=>{
      if(!p.data.boat_types.some(t=>t.id===(n.type_id||"opti")))fail("Bitte einen vorhandenen Bootstyp wählen.");
      if(prev && n.type_id!==prev.type_id)fail("Der Bootstyp kann nach Anlage nicht geändert werden; Teile bleiben damit korrekt zugeordnet.");
    },
  },
  parts: {
    cols: { condition: oneOf("ok", "missing", "repair", "replace"), note: str },
    insert: false,
    may: manager,
  },
  assignments: {
    cols: { boat_id: ref, child_id: ref, starts_on: day, ends_on: day },
    insert: true,
    may: manager,
    validate: (p, n) => {
      if (n.ends_on < n.starts_on) fail("Das Ende muss nach dem Beginn liegen.");
      if (p.data.people.find((x) => x.id === n.child_id)?.kind !== "child")
        fail("Person ist kein Kind.");
      if (
        p.data.assignments.some(
          (a) =>
            a.id !== n.id &&
            (a.boat_id === n.boat_id || a.child_id === n.child_id) &&
            a.starts_on <= n.ends_on &&
            a.ends_on >= n.starts_on,
        )
      )
        fail("Zuordnungszeiträume überschneiden sich.");
    },
  },
  workshop: {
    cols: { boat_id: ref, part_id: ref, title: requiredText("Werkstattarbeit", 200), note: str, done: bool },
    insert: true,
    may: manager,
    validate: (p, n) => {
      if (n.part_id && p.data.parts.find((x) => x.id === n.part_id)?.boat_id !== n.boat_id)
        fail("Teil gehört zu anderem Boot.");
    },
  },
  events: {
    cols: {
      title: requiredText("Termintitel", 160),
      starts_at: instant,
      ends_at: instant,
      location: str,
      kind: oneOf("training", "regatta", "other"),
      group_id: ref,
      trainer_id: ref,
    },
    insert: true,
    // Trainer duerfen eigene Termine in ihren Gruppen anlegen und aendern.
    may: (p, n, prev) => {
      if (p.manager) return true;
      const own = (r: Row) =>
        p.ctx.role === "trainer" && r.trainer_id === p.ctx.person && p.canGroup(r.group_id);
      return own(n) && (!prev || own(prev));
    },
    validate: (p, n) => {
      if (n.ends_at <= n.starts_at) fail("Das Ende muss nach dem Beginn liegen.");
      const chain = p.ancestors(n.group_id);
      if (!p.data.trainer_groups.some((t) => t.trainer_id === n.trainer_id && chain.has(t.group_id)))
        fail("Trainer gehört nicht zur Gruppe.");
    },
  },
  settings: {
    cols: { privacy_contact: str, privacy_text: str, retention_months: int },
    insert: false,
    may: (p) => p.ctx.role === "admin",
  },
};
const toDb = (table: string, row: Row) => {
  const out = { ...row };
  if (table === "boat_types" && Array.isArray(out.parts)) out.parts=JSON.stringify(out.parts);
  if (table === "workshop") out.done = out.done ? 1 : 0;
  return out;
};

function upsertStatement(db: D1Database, table: string, values: Row, isInsert: boolean) {
  const cols = Object.keys(values).filter((c) => c !== "id");
  if (isInsert) {
    const all = ["id", ...cols];
    return db
      .prepare(
        `INSERT INTO ${table} (${all.join(", ")}) VALUES (${all.map((_, i) => "?" + (i + 1)).join(", ")})`,
      )
      .bind(...all.map((c) => values[c]));
  }
  return db
    .prepare(
      `UPDATE ${table} SET ${cols.map((c, i) => `${c} = ?${i + 1}`).join(", ")} WHERE id = ?${cols.length + 1}`,
    )
    .bind(...cols.map((c) => values[c]), table === "settings" ? 1 : values.id);
}

async function write(db: D1Database, user: User, b: Row, snapshot?: Data) {
  const table = String(b.table || "");
  const spec = SPECS[table];
  const input = b.row;
  if (!spec || !input || typeof input !== "object") throw new HttpError(400, "Ungültige Anfrage");
  if (table === "boats" && "winter_steps" in input)
    throw new HttpError(400, "Dieses Bootsfeld wird nicht mehr unterstützt.");
  const data = snapshot ?? await loadAll(db);
  const p = policyFor(user, data);
  const id = table === "settings" ? 1 : input.id ? String(input.id) : "";
  const prevRow =
    table === "settings" ? data.settings[0] : id ? data[table].find((r) => r.id === id) : undefined;
  const changes: Row = {};
  for (const [col, conv] of Object.entries(spec.cols))
    if (col in input) changes[col] = conv(input[col]);
  let isInsert: boolean;
  if (prevRow) isInsert = false;
  else if (id && spec.upsert) isInsert = true;
  else if (!id && spec.insert) isInsert = true;
  else throw new HttpError(id ? 404 : 400, id ? "Eintrag nicht gefunden." : "Ungültige Anfrage");
  const prev = prevRow ? toDb(table, prevRow) : undefined;
  const next: Row = { ...(prev || {}), ...changes, id: id || uuid() };
  // Pruefungen arbeiten mit den Werten, wie sie in der Datenbank stehen.
  const check = { ...next, ...(table === "settings" ? { id: 1 } : {}) };
  if (!spec.may(p, check, prev)) throw new HttpError(403, "Keine Berechtigung");
  spec.validate?.(p, check, prev);
  const values: Row = { id: next.id, ...changes };
  if (table === "events" && isInsert) values.created_by = user.uid;
  if(table==='shopping_items') {
    if(isInsert){values.created_by=user.uid;values.status=values.status||'needed';values.quantity=values.quantity||'1';}
    const status=values.status||prev?.status||'needed';
    if(isInsert||status!==prev?.status) {
      values.ordered_at=status==='needed'?null:prev?.ordered_at||new Date().toISOString();
      values.delivered_at=status==='delivered'?new Date().toISOString():null;
    }
  }

  if (table === "boats" && isInsert) { values.type_id=values.type_id||"opti"; values.season=values.season||Number(berlinToday().slice(0,4)); values.number=values.number||Math.max(0,...data.boats.map(b=>b.number))+1; }

  const statements: D1PreparedStatement[] = [upsertStatement(db, table, values, isInsert)];
  if (table === "parts") statements.push(...syncWorkshop(db, data, next));
  if (table === "boats" && isInsert) {
    const type=data.boat_types.find(t=>t.id===values.type_id)!;
    statements.push(...type.parts.map((name:string)=>db.prepare("INSERT INTO parts(id,boat_id,name) VALUES (?1,?2,?3)").bind(uuid(),next.id,name)));
  }
  await db.batch(statements);
  return { id: table === "settings" ? true : next.id };
}

// Wie der fruehere Trigger parts_workshop: ein Schaden erzeugt genau eine offene
// Werkstattarbeit, "In Ordnung" schliesst sie.
function syncWorkshop(db: D1Database, data: Data, part: Row): D1PreparedStatement[] {
  if (part.condition === "ok")
    return [
      db.prepare("UPDATE workshop SET done = 1 WHERE part_id = ?1 AND done = 0").bind(part.id),
    ];
  const label = { missing: "fehlt", repair: "Reparatur nötig", replace: "ersetzen" }[
    part.condition as string
  ];
  const title = `${part.name}: ${label}`;
  const open = data.workshop.find((w) => w.part_id === part.id && !w.done);
  if (open)
    return [
      db
        .prepare("UPDATE workshop SET title = ?1, note = ?2 WHERE id = ?3")
        .bind(title, part.note, open.id),
    ];
  return [
    db
      .prepare("INSERT INTO workshop (id, boat_id, part_id, title, note) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(uuid(), part.boat_id, part.id, title, part.note),
  ];
}

const DELETABLE = ["people", "groups", "assignments", "workshop", "events", "regattas", "shopping_items"];
async function remove(db: D1Database, user: User, b: Row, snapshot?: Data) {
  const table = String(b.table || "");
  const id = String(b.id || "");
  if (!DELETABLE.includes(table)) throw new HttpError(400, "Ungültige Anfrage");
  const data = snapshot ?? await loadAll(db);
  const p = policyFor(user, data);
  const row = data[table].find((r) => r.id === id);
  if (!row) throw new HttpError(404, "Eintrag nicht gefunden.");
  const allowed = table === "events" ? SPECS.events.may(p, row, row) : table === "shopping_items" ? SPECS.shopping_items.may(p,row,row) : p.manager;
  if (!allowed) throw new HttpError(403, "Keine Berechtigung");
  if(table==='events' && data.training_registrations.some(r=>r.event_id===id) && !(b.purge===true&&user.role==='admin'&&row.status==='cancelled'))
    fail("Dieser Termin hat Anmeldungen. Bitte den Termin absagen, damit Hinweise und Anmeldehistorie erhalten bleiben.");
  if(table==='people' && await db.prepare("SELECT id FROM profiles WHERE person_id=?1 AND active=1 AND role IN ('admin','youth') LIMIT 1").bind(id).first())
    fail("Diese Person gehört zu einem aktiven Leitungskonto. Bitte zuerst das zugehörige Konto verwalten.");
  const statements = [db.prepare(`DELETE FROM ${table} WHERE id = ?1`).bind(id)];
  // Eltern- und Trainerkonten ohne Person verlieren den Zugang (wie der fruehere Trigger).
  if (table === "people")
    statements.unshift(
      db
        .prepare(
          "UPDATE profiles SET active = 0 WHERE person_id = ?1 AND role IN ('parent', 'trainer')",
        )
        .bind(id),
    );
  await db.batch(statements);
  return { ok: true };
}

// Person samt Familien- bzw. Gruppenzuordnungen in einem Schritt (frueher save_person).
async function savePerson(db: D1Database, user: User, b: Row, snapshot?: Data) {
  const data = snapshot ?? await loadAll(db);
  const p = policyFor(user, data);
  if (!p.manager) throw new HttpError(403, "Keine Berechtigung");
  const payload = b.payload || {};
  const kind = String(payload.kind || "");
  if (!["child", "guardian", "trainer", "member"].includes(kind)) fail("Ungültiger Personentyp.");
  const id = payload.id ? String(payload.id) : uuid();
  const existing = data.people.find((x) => x.id === id);
  if (payload.id && !existing)
    throw new HttpError(404, "Diese Person wurde inzwischen gelöscht. Bitte die Liste neu laden.");
  if (existing && existing.kind !== kind) fail("Personentyp kann nicht geändert werden.");
  const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(String))];
  const related = ids(b.related_ids);
  const groups = ids(b.group_ids);
  const kindOf = (x: string) => data.people.find((q) => q.id === x)?.kind;
  if (kind === "child" && related.some((x) => kindOf(x) !== "guardian"))
    fail("Ungültige Kind–Eltern-Zuordnung.");
  if (kind === "guardian" && related.some((x) => kindOf(x) !== "child"))
    fail("Ungültige Kind–Eltern-Zuordnung.");
  const legacy=String(payload.name||"").trim();
  const first=String(payload.first_name ?? (legacy.split(/\s+/)[0]||"")).trim(),last=String(payload.last_name ?? legacy.split(/\s+/).slice(1).join(" ")).trim();
  if (!first || first.length>60 || last.length>60 || first.length+last.length+1>120 || (("first_name" in payload || "last_name" in payload) && !last)) fail("Bitte Vorname und Nachname mit jeweils maximal 60 Zeichen eingeben.");
  if (payload.email && !emailAddress(payload.email))fail("Bitte eine gültige E-Mail-Adresse eingeben.");
  if (String(payload.email||"").length>254 || String(payload.phone||"").length>60) fail("Kontaktangaben sind zu lang.");
  if(kind==="member" && (related.length||groups.length))fail("Mitglieder erhalten hier keine Familien- oder Trainerzuordnungen.");
  const statements = [
    db
      .prepare(
        `INSERT INTO people (id, name, kind, email, phone, group_id,first_name,last_name,member_only) VALUES (?1, ?2, ?3, ?4, ?5, ?6,?7,?8,?9)
         ON CONFLICT (id) DO UPDATE SET name = excluded.name, email = excluded.email,
           phone = excluded.phone, group_id = excluded.group_id,first_name=excluded.first_name,last_name=excluded.last_name,member_only=excluded.member_only`,
      )
      .bind(
        id,
        [first,last].filter(Boolean).join(" "),
        kind === "member" ? "guardian" : kind,
        String(payload.email ?? ""),
        String(payload.phone ?? ""),
        payload.group_id ? String(payload.group_id) : null,
        first,last,kind === "member" ? 1 : 0,
      ),
  ];
  if (kind === "child") {
    statements.push(db.prepare("DELETE FROM guardians WHERE child_id = ?1").bind(id));
    for (const g of related)
      statements.push(
        db.prepare("INSERT INTO guardians (child_id, guardian_id) VALUES (?1, ?2)").bind(id, g),
      );
  } else if (kind === "guardian") {
    statements.push(db.prepare("DELETE FROM guardians WHERE guardian_id = ?1").bind(id));
    for (const c of related)
      statements.push(
        db.prepare("INSERT INTO guardians (child_id, guardian_id) VALUES (?1, ?2)").bind(c, id),
      );
  } else if(kind === "trainer") {
    statements.push(db.prepare("DELETE FROM trainer_groups WHERE trainer_id = ?1").bind(id));
    for (const g of groups)
      statements.push(
        db.prepare("INSERT INTO trainer_groups (trainer_id, group_id) VALUES (?1, ?2)").bind(id, g),
      );
  }
  await db.batch(statements);
  return { id };
}

// Create only a restricted parent account, never link submitted addresses,
// existing accounts, children, groups or roles from the registration request.
async function groupSignup(db: D1Database, request: Request, b: Row) {
  const email = emailAddress(b.email);
  const name = typeof b.name === "string" ? b.name.trim().replace(/\s+/g," ") : "";
  if (!email || !name || name.length > 120) fail("Gib deinen Namen und deine persönliche E-Mail-Adresse ein.");
  const problem = passwordProblem(b.password);
  if (problem) fail(problem);
  const token = typeof b.token === "string" ? b.token : "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new HttpError(410, "Dieser Vereinseinladungslink ist nicht mehr gültig.");
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) {
    const key = "group-signup-ip:" + await sha256(ip);
    await checkRate(db, key, 30);
    await failed(db, key);
  }
  const tokenHash = await sha256(token);
  const link = await db.prepare("SELECT id FROM group_invites WHERE token_hash=?1 AND disabled_at IS NULL").bind(tokenHash).first();
  if (!link) throw new HttpError(410, "Dieser Vereinseinladungslink ist nicht mehr gültig.");

  const id = uuid();
  const personId = uuid();
  const created = new Date().toISOString();
  const [first, ...last] = name.split(" ");
  // The link validity and email availability are checked in the same D1 write
  // transaction as the account and its attribution. Deactivation and duplicate
  // registrations can't leave a partial user or an untracked account.
  const [inserted] = await db.batch([
    db.prepare(`INSERT INTO users(id,email,pw_hash)
      SELECT ?1,?2,?3 FROM group_invites WHERE id=?4 AND token_hash=?5 AND disabled_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM users WHERE email=?2 COLLATE NOCASE)
      AND NOT EXISTS(SELECT 1 FROM people WHERE email=?2 COLLATE NOCASE)`)
      .bind(id, email, await hashPassword(b.password), link.id, tokenHash),
    db.prepare(`INSERT INTO people(id,name,kind,email,first_name,last_name)
      SELECT ?1,?2,'guardian',?3,?4,?5 FROM users WHERE id=?6`)
      .bind(personId,name,email,first,last.join(" "),id),
    db.prepare("INSERT INTO profiles(id,person_id,role,active) SELECT ?1,?2,'parent',1 FROM users WHERE id=?1")
      .bind(id,personId),
    db.prepare("INSERT INTO group_invite_signups(id,invite_id,user_id,created_at) SELECT ?1,?2,?3,?4 FROM users WHERE id=?3")
      .bind(uuid(),link.id,id,created),
  ]);
  if (!inserted.meta?.changes) {
    const stillActive = await db.prepare("SELECT id FROM group_invites WHERE id=?1 AND disabled_at IS NULL").bind(link.id).first();
    if (!stillActive) throw new HttpError(410, "Dieser Vereinseinladungslink ist nicht mehr gültig.");
    throw new HttpError(409, "Für diese E-Mail-Adresse ist keine neue Registrierung möglich. Melde dich mit deinem Zugang an oder wende dich an die Jugendleitung.");
  }
  const session = await createSession(db, id);
  return json({ok:true}, 201, {"Set-Cookie": sessionCookie(session)});
}

// ---------- Konten (frueher Supabase-Function "admin") ----------
async function adminAction(db: D1Database, user: User & { role: Role }, b: Row, origin: string) {
  if (user.role !== "admin" && user.role !== "youth") throw new HttpError(403, "Keine Berechtigung");
  if (b.action === "invite") {
    const role = String(b.role || "");
    if (!roles.includes(role) || (user.role !== "admin" && role !== "parent"))
      throw new HttpError(403, "Diese Rolle darf nur ein Admin einladen.");
    const person = await db
      .prepare("SELECT * FROM people WHERE id = ?1")
      .bind(String(b.person_id || ""))
      .first();
    if (!person || !person.email || !canInvite(user.role, role, person.member_only ? "member" : person.kind))
      fail("Person und E-Mail zuerst passend anlegen.");
    const email = String(person!.email).trim().toLowerCase();
    if (await db.prepare("SELECT 1 AS x FROM profiles WHERE person_id = ?1").bind(person!.id).first())
      throw new HttpError(409, "Person hat bereits ein Konto. In der Kontenliste einen neuen Link erzeugen.");
    if (await db.prepare("SELECT 1 AS x FROM users WHERE email = ?1").bind(email).first())
      throw new HttpError(409, "Diese E-Mail hat bereits ein Konto. In der Kontenliste einen neuen Link erzeugen.");
    const id = uuid();
    const { link, statements } = await tokenLink(db, origin, id, "invite");
    await db.batch([
      db.prepare("INSERT INTO users (id, email) VALUES (?1, ?2)").bind(id, email),
      db
        .prepare("INSERT INTO profiles (id, person_id, role, active) VALUES (?1, ?2, ?3, 1)")
        .bind(id, person!.id, role),
      ...statements,
    ]);
    return { ok: true, link, email };
  }
  if (user.role !== "admin") throw new HttpError(403, "Nur für Admins");
  if (b.action === "group_invite_create") {
    const label = typeof b.label === "string" ? b.label.trim() : "";
    if (!label || label.length > 100) fail("Gib dem Vereinslink einen Namen mit höchstens 100 Zeichen.");
    const id = uuid(), token = randomToken();
    await db.prepare("INSERT INTO group_invites(id,label,token_hash,created_at,created_by) VALUES (?1,?2,?3,?4,?5)")
      .bind(id,label,await sha256(token),new Date().toISOString(),user.uid).run();
    // Fragments never travel in browser request URLs or Referer headers.
    return {ok:true,id,link:`${origin}/#vereinslink=${token}`};
  }
  if (b.action === "group_invite_list") {
    const [links, uses] = await db.batch([
      db.prepare("SELECT id,label,created_at,disabled_at FROM group_invites ORDER BY created_at DESC,id"),
      db.prepare(`SELECT s.id,s.invite_id,s.user_id,s.created_at,pe.name,u.email,p.active
        FROM group_invite_signups s LEFT JOIN users u ON u.id=s.user_id
        LEFT JOIN profiles p ON p.id=s.user_id LEFT JOIN people pe ON pe.id=p.person_id
        ORDER BY s.created_at DESC,s.id`),
    ]);
    const signups = new Map<string, Row[]>();
    for (const use of uses.results) {
      const row = {...use, active:!!use.active};
      const items = signups.get(use.invite_id) || [];
      items.push(row);
      signups.set(use.invite_id,items);
    }
    return { links: links.results.map(link=>({...link, signups:signups.get(link.id)||[]})) };
  }
  if (b.action === "group_invite_disable") {
    const id = String(b.id || "");
    const link = await db.prepare("SELECT id FROM group_invites WHERE id=?1").bind(id).first();
    if (!link) throw new HttpError(404,"Vereinslink nicht gefunden.");
    await db.prepare("UPDATE group_invites SET disabled_at=?1,disabled_by=?2 WHERE id=?3 AND disabled_at IS NULL")
      .bind(new Date().toISOString(),user.uid,id).run();
    return {ok:true};
  }
  if (b.action === "group_invite_suspend") {
    const signupId = String(b.id || "");
    // The attribution row is authoritative, and this one-click action only
    // disables the restricted parent accounts; promoted users use normal admin controls.
    const [updated] = await db.batch([
      db.prepare(`UPDATE profiles SET active=0 WHERE role='parent' AND active=1
        AND id=(SELECT user_id FROM group_invite_signups WHERE id=?1)`).bind(signupId),
      ...["sessions","auth_tokens","oauth_access","oauth_refresh","oauth_codes"].map(table=>db.prepare(
        `DELETE FROM ${table} WHERE user_id=(SELECT s.user_id FROM group_invite_signups s JOIN profiles p ON p.id=s.user_id WHERE s.id=?1 AND p.role='parent' AND p.active=0)`
      ).bind(signupId)),
    ]);
    if (!updated.meta?.changes) throw new HttpError(409,"Konto bereits gesperrt oder über Mitgliederkonten & Rollen zu verwalten.");
    return {ok:true};
  }
  if (b.action === "accounts") {
    const { results } = await db
      .prepare(
        `SELECT p.id, p.role, p.active, p.person_id, u.email AS login, u.pw_hash IS NOT NULL AS ready,
                pe.name AS person_name, pe.email AS person_email
         FROM profiles p JOIN users u ON u.id = p.id LEFT JOIN people pe ON pe.id = p.person_id
         ORDER BY p.role, u.email`,
      )
      .all();
    return {
      accounts: results.map((a) => ({
        id: a.id,
        role: a.role,
        active: !!a.active,
        person_id: a.person_id,
        email: a.login,
        ready: !!a.ready,
        people: a.person_id ? { name: a.person_name, email: a.person_email } : null,
      })),
    };
  }
  const targetId = String(b.id || "");
  const target = await db
    .prepare(
      "SELECT p.*, u.pw_hash IS NOT NULL AS ready FROM profiles p JOIN users u ON u.id = p.id WHERE p.id = ?1",
    )
    .bind(targetId)
    .first();
  if (!target) throw new HttpError(404, "Konto nicht gefunden.");
  if (b.action === "link") {
    const { link, statements } = await tokenLink(
      db,
      origin,
      targetId,
      target.ready ? "recovery" : "invite",
    );
    await db.batch(statements);
    return { ok: true, link };
  }
  if (!canManageAccount(user.role, user.uid, targetId))
    fail("Das eigene Konto hier nicht ändern oder löschen.");
  const keepLastAdmin = async (removesAdmin: boolean) => {
    if (target.role !== "admin" || !target.active || !removesAdmin) return;
    const other = await db
      .prepare("SELECT 1 AS x FROM profiles WHERE role = 'admin' AND active = 1 AND id <> ?1")
      .bind(targetId)
      .first();
    if (!other) fail("Mindestens ein aktiver Admin muss erhalten bleiben.");
  };
  if (b.action === "update") {
    const role = String(b.role || "");
    if (!roles.includes(role) || typeof b.active !== "boolean") fail("Ungültige Rolle");
    let active = b.active;
    const person = target.person_id
      ? await db.prepare("SELECT kind,member_only FROM people WHERE id = ?1").bind(target.person_id).first()
      : null;
    if (!person && (role === "parent" || role === "trainer")) active = false;
    else if (
      (role === "parent" && (person?.kind !== "guardian" || person?.member_only)) ||
      (role === "trainer" && person?.kind !== "trainer")
    )
      fail("Kontorolle passt nicht zur Person.");
    await keepLastAdmin(role !== "admin" || !active);
    await db
      .prepare("UPDATE profiles SET role = ?1, active = ?2 WHERE id = ?3")
      .bind(role, active ? 1 : 0, targetId)
      .run();
    return { ok: true };
  }
  if (b.action === "delete") {
    await keepLastAdmin(true);
    await db.prepare("DELETE FROM users WHERE id = ?1").bind(targetId).run();
    return { ok: true };
  }
  fail("Unbekannte Aktion");
}

// Beide Uploadwege prüfen die Bildkennung; ein Dateiname/MIME-Typ allein reicht nicht.
function validPhoto(v: Uint8Array, mime: string) {
  if (mime === "image/jpeg") return v[0] === 255 && v[1] === 216 && v[2] === 255;
  if (mime === "image/png") return [137,80,78,71,13,10,26,10].every((b,i)=>v[i]===b);
  return mime === "image/webp" && String.fromCharCode(...v.slice(0,4)) === "RIFF" && String.fromCharCode(...v.slice(8,12)) === "WEBP";
}
// ---------- Fotos ----------
async function uploadPhoto(db: D1Database, user: User, request: Request, url: URL) {
  const data = await loadAll(db);
  const p = policyFor(user, data);
  if (!p.manager) throw new HttpError(403, "Keine Berechtigung");
  const mime = (request.headers.get("Content-Type") || "").split(";")[0].trim();
  const ext = PHOTO_TYPES[mime];
  if (!ext) fail("Bitte JPEG, PNG oder WebP hochladen.");
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) fail("Das Foto ist leer.");
  if (bytes.byteLength > MAX_PHOTO)
    throw new HttpError(413, "Das Foto ist zu groß, bitte erneut versuchen.");
  if (!validPhoto(new Uint8Array(bytes), mime)) fail("Die Datei ist kein gültiges Bild.");
  const boat = url.searchParams.get("boat_id") || "";
  const part = url.searchParams.get("part_id") || null;
  const job = url.searchParams.get("workshop_id") || null;
  if (
    !data.boats.some((x) => x.id === boat) ||
    (part && data.parts.find((x) => x.id === part)?.boat_id !== boat) ||
    (job && data.workshop.find((x) => x.id === job)?.boat_id !== boat)
  )
    fail("Foto-Zuordnung ungültig.");
  const id = uuid();
  const path = `${boat}/${id}.${ext}`;
  await db
    .prepare(
      "INSERT INTO photos (id, boat_id, workshop_id, part_id, path, mime, data) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
    )
    .bind(id, boat, job, part, path, mime, bytes)
    .run();
  return { id, path };
}
// D1 liefert BLOBs je nach Version als ArrayBuffer oder Zahlen-Array.
function toBytes(v: unknown): Uint8Array<ArrayBuffer> {
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v))
    return Uint8Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  return new Uint8Array();
}
async function photoFile(db: D1Database, user: User, id: string) {
  const meta = await db
    .prepare("SELECT boat_id, mime FROM photos WHERE id = ?1")
    .bind(id)
    .first();
  // Fremde Fotos wie nicht vorhandene behandeln.
  if (!meta || !policyFor(user, await loadAll(db)).canBoat(meta.boat_id))
    throw new HttpError(404, "Foto nicht gefunden.");
  const row = await db.prepare("SELECT data FROM photos WHERE id = ?1").bind(id).first();
  return new Response(toBytes(row?.data), {
    headers: {
      "Content-Type": meta.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

async function registerTraining(db:D1Database,user:User,b:Row,snapshot?:Data) {
  const d=snapshot??await loadAll(db),p=policyFor(user,d),event=d.events.find(e=>e.id===b.event_id),child=d.people.find(c=>c.id===b.child_id);
  if(!event || !p.canGroup(event.group_id) || !child || child.kind!=="child" || !p.canChild(child.id))throw new HttpError(404,"Training oder Kind nicht gefunden.");
  const owns=p.manager || (user.role==="parent"&&d.guardians.some(g=>g.guardian_id===user.profile?.person_id&&g.child_id===child.id)) || (user.role==="trainer"&&p.canGroup(child.group_id));
  if(!owns)throw new HttpError(403,"Keine Berechtigung");
  if(event.kind!=="training"||!child.group_id||!p.ancestors(child.group_id).has(event.group_id))fail("Dieses Training passt nicht zur Gruppe des Kindes.");
  if(event.status==='cancelled')fail("Dieses Training ist abgesagt. Deine bisherige Anmeldung bleibt erhalten.");
  if(new Date(event.starts_at).getTime()<=Date.now())fail("Dieses Training hat bereits begonnen.");
  if(!["registered","cancelled"].includes(b.status))fail("Ungültiger Anmeldestatus.");
  const id=uuid();
  await db.prepare("INSERT INTO training_registrations(id,event_id,child_id,status,registered_by) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(event_id,child_id) DO UPDATE SET status=excluded.status,registered_by=excluded.registered_by,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(id,event.id,child.id,b.status,user.uid).run();
  return {id:(await db.prepare("SELECT id FROM training_registrations WHERE event_id=?1 AND child_id=?2").bind(event.id,child.id).first())!.id,status:b.status};
}

// Bearer-Identität wird bei jedem Aufruf erneut geprüft: Sperren und Rollenänderungen
// wirken sofort auch für bereits verbundene ChatGPT-Konten.
async function ensureMemberPerson(db:D1Database,id:string,email:string){
  const personId='account-'+id;
  await db.batch([
    db.prepare("INSERT INTO people(id,name,kind,email,member_only) VALUES (?1,?2,'guardian',?2,1) ON CONFLICT(id) DO NOTHING").bind(personId,email),
    db.prepare("UPDATE profiles SET person_id=?1 WHERE id=?2 AND person_id IS NULL").bind(personId,id),
  ]);
  return personId;
}
async function chatUser(db:D1Database,id:string):Promise<User|null>{
  const r=await db.prepare("SELECT u.id,u.email,p.role,p.person_id,p.active FROM users u JOIN profiles p ON p.id=u.id WHERE u.id=?1 AND p.active=1").bind(id).first();
  if(r&&!r.person_id&&['admin','youth'].includes(r.role))r.person_id=await ensureMemberPerson(db,r.id,r.email);
  return r?{uid:r.id,email:r.email,role:r.role as Role,profile:{id:r.id,person_id:r.person_id,role:r.role,active:true},passwordOnly:false,sessionId:""}:null;
}
async function chatAction(db:D1Database,actor:ChatUser,name:string,a:Row,origin:string){
  const user=await chatUser(db,actor.uid);if(!user)throw new HttpError(403,"Dein Zugang ist nicht aktiv.");
  const d=await loadAll(db),p=policyFor(user,d),v=p.visible();
  const compact=(x:unknown)=>String(x||"").toLocaleLowerCase("de-DE").replace(/\s+/g,"");
  const find=(rows:Row[],value:unknown,label:string)=>{
    const matches=rows.filter(r=>r.id===value||[r.name,r.title,r.sail_number].some(x=>x&&compact(x)===compact(value)));
    if(matches.length!==1)throw new HttpError(400,matches.length?label+" ist mehrdeutig. Bitte eine eindeutige ID wählen.":label+" nicht gefunden oder nicht freigegeben.");
    return matches[0];
  };
  const boat=()=>find(v.boats,a.boat,"Boot");
  const group=()=>find(v.groups,a.group,"Gruppe");
  const person=(value:unknown,kind?:string)=>find(v.people.filter(r=>!kind||r.kind===kind),value,"Person");
  const take=(keys:string[])=>Object.fromEntries(keys.filter(k=>a[k]!==undefined).map(k=>[k,a[k]]));
  // Datensnapshot nur innerhalb dieses Aufrufs wiederverwenden.
  const save=(table:string,row:Row)=>write(db,user,{table,row},d);
  const search=(rows:Row[])=>rows.filter(r=>!a.query||compact([r.name,r.title,r.sail_number,r.location,r.note,r.report].join(" ")).includes(compact(a.query)));
  switch(name){
    case 'club_overview':return {role:user.role,boat_types:v.boat_types,groups:v.groups,boats:v.boats.length,open_repairs:v.workshop.filter(r=>!r.done).length,shopping_needed:v.shopping_items.filter(i=>i.status==='needed').length,next_events:v.events.filter(e=>new Date(e.ends_at).getTime()>Date.now()).slice(0,20)};
    case 'search_boats':return v.boats.map(b=>({...b,type_name:v.boat_types.find(t=>t.id===b.type_id)?.name,open_repairs:v.workshop.filter(w=>w.boat_id===b.id&&!w.done).length})).filter(b=>!a.query||compact(JSON.stringify(b)).includes(compact(a.query)));
    case 'list_people':return search(v.people);
    case 'list_events':return v.events.filter(e=>(!a.from||berlinToday(new Date(e.starts_at))>=a.from)&&(!a.to||berlinToday(new Date(e.starts_at))<=a.to)&&(!a.kind||e.kind===a.kind)&&(!a.group||e.group_id===group().id)).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
    case 'list_repair_orders':return v.workshop.filter(w=>(a.done===undefined||w.done===a.done)&&(!a.boat||w.boat_id===boat().id));
    case 'list_shopping_items':return search(v.shopping_items.filter(i=>(!a.status||i.status===a.status)&&(!a.boat||i.boat_id===boat().id)));
    case 'add_shopping_item':return save('shopping_items',{boat_id:a.boat?boat().id:null,title:a.title,quantity:a.quantity||'1',note:a.note||'',supplier:a.supplier||'',status:'needed'});
    case 'update_shopping_item':return save('shopping_items',{id:find(v.shopping_items,a.id,'Einkaufsposition').id,...take(['title','quantity','note','supplier']),...(a.boat!==undefined?{boat_id:a.boat?boat().id:null}:{})});
    case 'set_shopping_status':return save('shopping_items',{id:find(v.shopping_items,a.id,'Einkaufsposition').id,status:a.status});
    case 'withdraw_shopping_request':return remove(db,user,{table:'shopping_items',id:find(v.shopping_items,a.id,'Einkaufsposition').id},d);
    case 'set_event_status':return changeEventStatus(db,user,d,{event_id:find(v.events,a.event,"Termin").id,status:a.status,reason:a.reason,revision:a.revision});
    case 'record_training_attendance':return recordAttendance(db,user,d,{event_id:find(v.events,a.event,"Training").id,child_id:person(a.child,'child').id,status:a.status});
    case 'list_training_attendance':return v.training_attendance.filter(r=>!a.event||r.event_id===find(v.events,a.event,"Training").id);
    case 'list_notifications':return v.notifications.filter(r=>!a.unread||!r.read_at);
    case 'list_regattas':return search(v.regattas);
    case 'my_profile':return {role:user.role,email:user.email,person:v.people.find(r=>r.id===user.profile?.person_id)||null};
    case 'training_registrations':return {children:v.people.filter(r=>r.kind==='child'),registrations:v.training_registrations.filter(r=>!a.event||r.event_id===find(v.events,a.event,"Training").id)};
    case 'create_repair_order':{
      const b=boat(),existing=v.workshop.find(w=>w.boat_id===b.id&&!w.done&&w.title===a.title&&String(w.note||'')===String(a.note||''));
      if(existing)return {id:existing.id,already_exists:true};
      return save('workshop',{boat_id:b.id,title:a.title,note:a.note||'',done:false});
    }
    case 'update_repair_order':return save('workshop',{id:find(v.workshop,a.id,"Reparaturauftrag").id,...take(['title','note','done'])});
    case 'check_boat_part':return save('parts',{id:find(v.parts.filter(r=>r.boat_id===boat().id),a.part,"Teil").id,condition:a.condition,note:a.note||''});
    case 'create_boat':return save('boats',{name:a.name,type_id:find(v.boat_types,a.type,"Bootstyp").id,sail_number:a.sail_number||'',location:a.location||'',season:Number(berlinToday().slice(0,4))});
    case 'update_boat':return save('boats',{id:boat().id,...take(['name','sail_number','location'])});
    case 'create_boat_type':return save('boat_types',{name:a.name,...take(['parts'])});
    case 'save_person':{
      const prev=a.id?person(a.id):undefined;
      const related=prev?d.guardians.filter(g=>g.child_id===prev.id||g.guardian_id===prev.id).map(g=>prev.kind==='child'?g.guardian_id:g.child_id):[];
      return savePerson(db,user,{payload:{...prev,...take(['id','first_name','last_name','kind','email','phone']),group_id:a.group?group().id:prev?.group_id||null},related_ids:a.related_ids||related,group_ids:a.trainer_group_ids||(prev?d.trainer_groups.filter(t=>t.trainer_id===prev.id).map(t=>t.group_id):[])},d);
    }
    case 'assign_boat':return save('assignments',{boat_id:boat().id,child_id:person(a.child,'child').id,starts_on:a.starts_on,ends_on:a.ends_on});
    case 'save_event':return save('events',{...take(['id','title','starts_at','ends_at','location','kind']),group_id:group().id,trainer_id:person(a.trainer,'trainer').id});
    case 'register_child_for_training':case 'cancel_training_registration':return registerTraining(db,user,{event_id:find(v.events,a.event,"Training").id,child_id:person(a.child,'child').id,status:name.startsWith('cancel')?'cancelled':'registered'},d);
    case 'save_regatta_report':return save('regattas',{...take(['id','title','sailed_on','location','report','result']),group_id:group().id});
    case 'list_accounts':return adminAction(db,requireRole(user),{action:'accounts'},'');
    case 'set_account_role':return adminAction(db,requireRole(user),{action:'update',...take(['id','role','active'])},'');
    case 'invite_member':return adminAction(db,requireRole(user),{action:'invite',person_id:person(a.person).id,role:a.role},origin);
    case 'delete_record':return remove(db,user,{table:a.table,id:a.id,purge:a.purge},d);
    default:throw new HttpError(404,'Unbekanntes Werkzeug.');
  }
}
