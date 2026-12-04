import React, { useState, useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Anchor,
  LayoutDashboard,
  Sailboat,
  Wrench,
  Users,
  CalendarDays,
  Settings,
  LogOut,
  Plus,
  ChevronLeft,
  ChevronRight,
  Search,
  Check,
  ArrowRight,
  Download,
  Camera,
  X,
  LockKeyhole,
  Menu,
  ShieldCheck,
  Mail,
  Phone,
  MapPin,
  MessageSquare,
  UserRound,
  ShoppingCart,
  Bell,
} from "lucide-react";
import {
  api,
  shrinkPhoto,
  type Session,
  roleNames,
  conditions,
  date,
  time,
  admin,
  type Row,
} from "./lib";
import "./style.css";
import {AttendancePanel,EventStatusPanel,Notifications,OperationsPanel} from './training-tools';
import {ShoppingList} from "./shopping";
import {GroupInvites} from "./group-invites";
import {MyProfile,TrainingSignup,ChatConnections} from "./member-tools";
import {Cover, MediaPanel, Regattas} from "./maritime";
import { berlinDate, berlinISO } from "./time";
import { boatLabel, matchesBoat, normalizeSailNumber } from "./boats";
const tables = [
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
] as const;
type Data = Record<(typeof tables)[number], Row[]>;
type InitialSession = { user: Session["user"] | null; profile: Row | null; passwordRequired?: boolean };
const empty = () =>
  Object.fromEntries(tables.map((t) => [t, []])) as unknown as Data;
const names: Record<string, string> = {
  home: "Übersicht",
  notifications:"Benachrichtigungen",
  boats: "Bootsflotte",
  profile:"Mein Profil",
  chat:"ChatGPT",
  shopping:"Einkauf & Material",
  workshop: "Werkstatt",
  people: "Menschen & Gruppen",
  calendar: "Kalender",
  regattas: "Regatta-Logbuch",
  settings: "Verwaltung",
  privacy: "Datenschutz",
};
const icons: Record<string, typeof Anchor> = {
  home: LayoutDashboard,
  notifications:Bell,
  boats: Sailboat,
  profile:UserRound,
  chat:MessageSquare,
  shopping:ShoppingCart,
  workshop: Wrench,
  people: Users,
  calendar: CalendarDays,
  regattas: Sailboat,
  settings: Settings,
};
const kinds: Record<string, string> = {
  member:"Mitglieder",
  child: "Kinder",
  guardian: "Eltern",
  trainer: "Trainer",
};
const eventTypes: Record<string, string> = {
  training: "Training",
  regatta: "Regatta",
  other: "Sonstiges",
};
function Button({
  children,
  onClick,
  secondary = false,
  disabled = false,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  secondary?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      className={secondary ? "btn secondary" : "btn"}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  const inputId = React.useId();
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      {React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<{ id?: string }>, {
            id: inputId,
          })
        : children}
    </div>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button className="icon" aria-label="Schließen" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Auth({ recover, notice, clubInvite }: { recover: boolean; notice: string; clubInvite: string | null }) {
  const [mode, setMode] = useState(recover ? "password" : clubInvite ? "clubSignup" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(notice);
  const [busy, setBusy] = useState(false);
  const submitting = React.useRef(false);
  useEffect(() => {
    if (recover) setMode("password");
  }, [recover]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (mode === "clubSignup") {
        await api("/api/auth/group-signup", {token:clubInvite,name,email,password});
        window.location.replace(location.pathname);
      } else if (mode === "password") {
        await api("/api/auth/password", { password });
        history.replaceState({}, "", location.pathname);
        window.location.reload();
      } else if (mode === "reset") {
        const result = await api<{message: string}>("/api/auth/recover", { email });
        setMessage(result.message);
      } else {
        await api("/api/auth/login", { email, password });
        window.location.reload();
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="auth">
      <div className="auth-story">
        <a href="https://www.rmdsc.de/" className="wordmark">
          RMDSC <span>HERRSCHING · AMMERSEE</span>
        </a>
        <div>
          <p className="eyebrow">JUGEND AN BORD</p>
          <h1>
            Zusammen segeln.
            <br />
            Zusammen anpacken.
          </h1>
          <p>
            Unser geschützter Platz für die Jugendflotte,
            <br />
            das Team und die nächste Zeit auf dem Wasser.
          </p>
        </div>
        <span>Rhein-Main-Donau-Segelclub e.V.</span>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <LockKeyhole size={32} />
          <h2>
            {mode === "reset"
              ? "Passwort zurücksetzen"
              : mode === "password"
                ? "Dein neues Passwort"
                : mode === "clubSignup" ? "Vereinskonto anlegen" : "Willkommen an Bord"}
          </h2>
          <p>
            {mode === "password"
              ? "Lege ein sicheres Passwort für dein persönliches Konto fest."
              : mode === "reset"
                ? "Gib die E-Mail-Adresse deines persönlichen Kontos ein. Du erhältst einen einmaligen Link, der eine Stunde gültig ist."
                : mode === "clubSignup" ? "Du wurdest in die RMDSC-Jugend-App eingeladen. Lege dein persönliches Konto an. Kinder und Gruppen werden nicht automatisch zugeordnet."
                : "Melde dich mit deinem persönlichen Vereinskonto an. Neue Konten werden vom Verein eingeladen."}
          </p>
          <form onSubmit={submit}>
            {mode === "clubSignup" && <Field label="Vor- und Nachname"><input required autoComplete="name" maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></Field>}
            {mode !== "password" && (
              <Field label={mode !== "login" ? "E-Mail-Adresse" : "E-Mail-Adresse oder Benutzername"}>
                <input
                  type={mode === "login" ? "text" : "email"}
                  autoComplete={mode === "login" ? "username" : "email"}
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
            )}
            {mode !== "reset" && (
              <Field label="Passwort">
                <input
                  type="password"
                  minLength={mode === "login" ? 1 : 12}
                  maxLength={mode === "clubSignup" ? 200 : undefined}
                  required
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
            )}
            {(mode === "password" || mode === "clubSignup") && (
              <p className="subtle">
                Mindestens 12 Zeichen mit Klein- und Großbuchstaben, Ziffer und
                Sonderzeichen.
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy
                ? "Bitte warten …"
                : mode === "reset"
                  ? "Reset-Link per E-Mail senden"
                  : mode === "password"
                    ? "Passwort speichern"
                    : mode === "clubSignup" ? "Konto anlegen" : "Sicher anmelden"}
              <ArrowRight size={17} />
            </Button>
          </form>
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
          {mode !== "password" && (
            <button
              className="text-btn"
              onClick={() => {
                setMode(mode === "login" ? "reset" : "login");
                setMessage("");
              }}
            >
              {mode === "login" ? "Passwort vergessen?" : mode === "clubSignup" ? "Ich habe schon ein Konto" : "Zurück zur Anmeldung"}
            </button>
          )}
          {mode === "login" && <p className="subtle">Den Einladungslink brauchst du nur beim ersten Mal. Danach meldest du dich mit deiner E-Mail-Adresse und deinem Passwort an.</p>}
          <div className="auth-foot">
            <ShieldCheck size={17} /> Persönliche Konten · geschützte
            Vereinsdaten
          </div>
          <a href="/datenschutz.html">Datenschutzhinweise</a>
        </div>
      </div>
    </div>
  );
}
function App() {
  const [clubInvite] = useState(()=>new URLSearchParams(location.hash.slice(1)).get("vereinslink"));
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [recover, setRecover] = useState(
    new URLSearchParams(location.search).has("konto"),
  );
  const [notice, setNotice] = useState("");
  const [data, setData] = useState<Data>(empty);
  const [page, setPage] = useState("home");
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<{ type: string; row?: Row } | null>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [fleetType,setFleetType]=useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [month, setMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [calendarView, setCalendarView] = useState("month");
  const [accounts, setAccounts] = useState<Row[]>([]);
  const [link, setLink] = useState<AccountLink | null>(null);
  const manager = profile?.role === "admin" || profile?.role === "youth";
  const isAdmin = profile?.role === "admin";
  const trainer = profile?.role === "trainer";
  useEffect(()=>{if(page==="settings"&&isAdmin)admin({action:"accounts"}).then(r=>setAccounts(r.accounts)).catch(e=>setToast("Fehler: "+e.message))},[page,isAdmin]);
  async function load() {
    setData(await api<Data>("/api/data"));
  }
  const initialSession = React.useRef<Promise<InitialSession> | null>(null);
  useEffect(() => {
    let live = true;
    initialSession.current ??= (async () => {
      const params = new URLSearchParams(location.search);
      const token = params.get("token_hash");
      const type = params.get("type");
      if (token && (type === "invite" || type === "recovery")) {
        params.delete("token_hash"); params.delete("type");
        history.replaceState({}, "", location.pathname + "?" + params);
        await api("/api/auth/verify", {token, type});
      }
      return api<InitialSession>("/api/session");
    })();
    initialSession.current.then(async (s) => {
      if (!live || !s.user) return;
      setSession({user:s.user});
      if (s.passwordRequired) { setRecover(true); return; }
      if (!s.profile?.active) {
        setNotice("Dein Zugang ist noch nicht freigeschaltet oder wurde deaktiviert. Bitte wende dich an die Jugendleitung.");
        return;
      }
      setProfile(s.profile);
      await load();
    }).catch((e) => {
      if (live) { setRecover(false); setNotice(e.message || "Der Link ist ungültig. Bitte fordere einen neuen an."); }
    }).finally(() => { if (live) setLoading(false); });
    return () => { live=false; };
  }, []);
  useEffect(() => {
    if (!profile) return;
    const refresh = () => load().catch((e) => setToast("Fehler: " + e.message));
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [profile?.id]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  async function run(action: () => Promise<void>, close = true) {
    setBusy(true);
    setToast("");
    try {
      await action();
      await load();
      if (profile?.role === "admin" && (modal?.type === "account" || modal?.type === "invite")) setAccounts((await admin({action:"accounts"})).accounts);
      if (close) setModal(null);
      setToast("Gespeichert.");
    } catch (e) {
      setToast("Fehler: " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function write(table: string, row: any) {
    return (await api("/api/write", { table, row })).id;
  }
  async function remove(table: string, id: string) {
    if (!confirm("Diesen Datensatz endgültig löschen?")) return;
    await run(async () => {
      await api("/api/delete", { table, id });
    });
  }
  const person = (id: string) => data.people.find((p) => p.id === id);
  const group = (id: string) =>
    data.groups.find((g) => g.id === id)?.name || "Ohne Gruppe";
  const boatParts = (id: string) => data.parts.filter((p) => p.boat_id === id);
  const jobs = (id?: string) =>
    data.workshop.filter((w) => !w.done && (!id || w.boat_id === id));
  const assignment = (id: string) =>
    data.assignments.find(
      (a) =>
        a.boat_id === id &&
        a.starts_on <= berlinDate(new Date().toISOString()) &&
        a.ends_on >= berlinDate(new Date().toISOString()),
    );
  function nav(p: string) {
    setPage(p);
    setQuery("");
    setFilter("all");
    setMenu(false);
  }
  if (loading)
    return (
      <div className="loading">
        <Anchor />
        <p>Jugendbereich wird geladen …</p>
      </div>
    );
  if (!session || recover || !profile)
    return <Auth recover={recover && !!session} notice={notice} clubInvite={clubInvite} />;
  const boatList = data.boats
    .filter(
      (b) =>
        matchesBoat({...b,type_name:data.boat_types.find(t=>t.id===b.type_id)?.name}, query) &&
        (fleetType==="all"||b.type_id===fleetType) &&
        (filter === "all" ||
          (filter === "workshop"
            ? jobs(b.id).length > 0
            : true)),
    )
    .sort((a, b) => a.number - b.number);
  const eventList = data.events
    .filter(
      (e) =>
        (groupFilter === "all" || e.group_id === groupFilter) &&
        (typeFilter === "all" || e.kind === typeFilter),
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const currentMonthEvents = eventList.filter((e) => {
    return (
      berlinDate(e.starts_at).slice(0, 7) ===
      `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`
    );
  });
  const nextEvents = eventList
    .filter((e) => e.status!=="cancelled" && new Date(e.ends_at) >= new Date())
    .slice(0, 4);

  const navItems = [
    "home",
    "boats",
    "workshop",
    "shopping",
    "calendar",
    "regattas",
    "people",
    "profile",
    "notifications",
    "chat",
    ...(isAdmin ? ["settings"] : []),
  ];
  return (
    <div className="shell">
      <aside className={menu ? "sidebar open" : "sidebar"}>
        <a href="https://www.rmdsc.de/" className="wordmark">
          RMDSC <span>JUGEND · HERRSCHING</span>
        </a>
        <div className="sidebar-label">UNSER JUGENDBEREICH</div>
        <nav>
          {navItems.map((p) => {
            const Icon = icons[p];
            return (
              <button
                key={p}
                className={page === p ? "active" : ""}
                onClick={() => nav(p)}
              >
                <Icon size={20} />
                {names[p]}
                {p === "workshop" && jobs().length > 0 && (
                  <span className="nav-count">{jobs().length}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="club-note">
            <span className="status-dot" /> Gemeinsam auf Kurs
            <p>Ammersee · seit 1948</p>
          </div>
          <button className="text-btn" onClick={() => nav("privacy")}>
            Datenschutz
          </button>
          <div className="user">
            <div className="avatar">
              {(person(profile.person_id)?.name || "Mitglied").slice(0, 1)}
            </div>
            <div>
              <strong>
                {person(profile.person_id)?.name || session.user.email}
              </strong>
              <small>{roleNames[profile.role]}</small>
            </div>
            <button
              className="icon"
              aria-label="Abmelden"
              onClick={() =>
                api("/api/auth/logout", {}).finally(() =>
                  window.location.replace("/"),
                )
              }
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      {menu && <div className="shade" onClick={() => setMenu(false)} />}
      <div className="main">
        <header className="topbar">
          <button
            className="icon mobile-menu"
            onClick={() => setMenu(!menu)}
            aria-label="Menü"
          >
            <Menu />
          </button>
          <span>
            Vereinsleben <ChevronRight size={14} />{" "}
            <strong>{names[page]}</strong>
          </span>
          <div className="top-right">
            <button className="icon notification-bell" aria-label={'Benachrichtigungen ('+data.notifications.filter(n=>!n.read_at).length+' ungelesen)'} onClick={()=>nav('notifications')}><Bell size={18}/>{data.notifications.some(n=>!n.read_at)&&<span>{data.notifications.filter(n=>!n.read_at).length}</span>}</button>
            <button
              className="icon"
              aria-label="Daten aktualisieren"
              onClick={() =>
                load()
                  .then(() => setToast("Daten aktualisiert."))
                  .catch((e) => setToast("Fehler: " + e.message))
              }
            >
              <Anchor size={15} />
            </button>
            <span className="private">
              <LockKeyhole size={13} /> Geschützter Bereich
            </span>
            <span className="today">
              {new Date().toLocaleDateString("de-DE", {
                weekday: "short",
                day: "numeric",
                month: "long",
              })}
            </span>
          </div>
        </header>
        <main>
          {isAdmin && session.user.email === "admin" && <div className="notice">
            Du nutzt noch das allgemeine Admin-Konto. Lege über Menschen &amp; Gruppen einen persönlichen Kontakt mit E-Mail-Adresse an und lade ihn unter Verwaltung als Admin ein. So kannst du dein Passwort später selbst per E-Mail zurücksetzen. Sperre das allgemeine Konto erst, wenn dein persönlicher Zugang funktioniert.
          </div>}
          {page === "notifications" && <Notifications items={data.notifications} refresh={load}/>}
          {page === "home" && (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">JUGEND AN BORD</p>
                  <h1>Alles an einem Steg.</h1>
                  <p>Boote, Menschen und Termine. Gemeinsam gut organisiert.</p>
                </div>

              </div>
              {profile.role === "parent" && !data.guardians.some(g=>g.guardian_id===profile.person_id) &&
                <div className="notice">Dein Konto ist aktiv. Persönliche Termine, Boote und Familienansichten erscheinen, sobald die Jugendleitung dein Konto zugeordnet hat.</div>}
              <section className="hero">
                <div>
                  <span className="hero-tag">UNSERE JUGENDFLOTTE</span>
                  <h2>
                    Wind im Segel.
                    <br />
                    Abenteuer im Kopf.
                  </h2>
                  <p>
                    Unsere Boote. Unsere Crew. Unsere Geschichten.
                    <br />
                    Gemeinsam raus auf den Ammersee.
                  </p>
                  <Button onClick={() => nav("boats")}>
                    Zur Bootsflotte <ArrowRight size={18} />
                  </Button>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="sail s1" />
                  <div className="sail s2" />
                  <div className="mast" />
                  <div className="hull" />
                  <div className="water w1" />
                  <div className="water w2" />
                  <span>AMMERSEE / HERRSCHING</span>
                </div>
              </section>
              <div className="stats">
                <Stat
                  label="Boote im Überblick"
                  value={data.boats.length}
                  icon={<Sailboat />}
                  note={
                    manager
                      ? "Unsere Vereinsflotte"
                      : "Deine zugeordneten Boote"
                  }
                  onClick={() => nav("boats")}
                />
                <Stat
                  label="Offene Arbeiten"
                  value={jobs().length}
                  icon={<Wrench />}
                  note="Für die Werkstatt vorgemerkt"
                  onClick={() => nav("workshop")}
                />
                <Stat
                  label="Regatta-Erinnerungen"
                  value={data.regattas.length}
                  icon={<Check />}
                  note="Bilder & Geschichten unserer Crew"
                  onClick={() => nav("regattas")}
                />
                <Stat
                  label="Kommende Termine"
                  value={
                    data.events.filter((e) => new Date(e.ends_at) >= new Date())
                      .length
                  }
                  icon={<CalendarDays />}
                  note="Training & Regatten"
                  onClick={() => nav("calendar")}
                />
              </div>
              <div className="dashboard-columns">
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Flotte auf einen Blick</h2>
                      <p>Jedes Boot. Unsere Crew.</p>
                    </div>
                    <button className="text-btn" onClick={() => nav("boats")}>
                      Alle ansehen <ArrowRight size={15} />
                    </button>
                  </div>
                  <div className="fleet-mini">
                    {data.boats
                      .sort((a, b) => a.number - b.number)
                      .map((b) => (
                        <button
                          key={b.id}
                          className={
                            jobs(b.id).length
                              ? "mini-boat warning"
                              : "mini-boat"
                          }
                          onClick={() => setModal({ type: "boat", row: b })}
                        >
                          <Sailboat size={26} />
                          <strong>{b.name}</strong>
                          {b.sail_number && <small className="sail-number">{b.sail_number}</small>}
                          <span>
                            {jobs(b.id).length
                              ? `${jobs(b.id).length} offen`
                              : "In Ordnung"}
                          </span>
                        </button>
                      ))}
                  </div>
                  {data.boats.length === 0 && (
                    <Empty text="Deiner Familie ist aktuell kein Boot zugeordnet." />
                  )}
                  <div className="legend">
                    <span>
                      <i className="dot green" /> In Ordnung
                    </span>
                    <span>
                      <i className="dot amber" /> Werkstattarbeit offen
                    </span>
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Nächste Termine</h2>
                      <p>Wir sehen uns am Wasser.</p>
                    </div>
                    <CalendarDays size={20} />
                  </div>
                  {nextEvents.length ? (
                    nextEvents.map((e) => (
                      <EventCard
                        key={e.id}
                        e={e}
                        groupName={group(e.group_id)}
                        onClick={() => setModal({ type: "event", row: e })}
                      />
                    ))
                  ) : (
                    <Empty
                      text="Noch keine Termine. Sobald Trainings oder Regatten geplant sind, findest du sie hier."
                      icon={<CalendarDays size={30} />}
                    />
                  )}
                  <button className="text-btn" onClick={() => nav("calendar")}>
                    Zum Kalender <ArrowRight size={15} />
                  </button>
                </section>
              </div>
              <div className="help-line">
                <ShieldCheck size={18} />
                <span>
                  Du siehst nur die Daten, die für deine Rolle und Gruppe
                  freigegeben sind.
                </span>
              </div>
            </>
          )}
          {page === "boats" && (
            <>
              <Heading
                title="Unsere Vereinsflotte"
                text="Optis, ILCAs und weitere Bootstypen. Eine gemeinsame Flotte."
                actions={manager?<div className="actions"><Button secondary onClick={()=>setModal({type:"boattype"})}>Bootstyp anlegen</Button><Button onClick={()=>setModal({type:"newboat"})}><Plus size={16}/>Boot anlegen</Button></div>:null}

              />
              <div className="toolbar">
                <div className="search">
                  <Search size={18} />
                  <input
                    aria-label="Boote suchen"
                    placeholder="Boot, Bootstyp, Segelnummer oder Lagerplatz …"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <div className="tabs">
                  {[
                    ["all", "Alle Boote"],
                    ["workshop", "Offene Arbeiten"],
                  ].map(([v, l]) => (
                    <button
                      key={v}
                      className={filter === v ? "selected" : ""}
                      onClick={() => setFilter(v)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <label className="fleet-type-filter">Bootstyp<select aria-label="Bootstyp filtern" value={fleetType} onChange={e=>setFleetType(e.target.value)}><option value="all">Alle Bootstypen</option>{data.boat_types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <div className="boat-grid">
                {boatList.map((b) => (
                  <button
                    className="boat-card"
                    key={b.id}
                    onClick={() => setModal({ type: "boat", row: b })}
                  >
                    <div className="boat-top">
                      <span className="boat-number">
                        {String(b.number).padStart(2, "0")}
                      </span>
                      <span
                        className={
                          jobs(b.id).length ? "badge amber" : "badge green"
                        }
                      >
                        {jobs(b.id).length
                          ? `${jobs(b.id).length} offene Arbeiten`
                          : "Teile in Ordnung"}
                      </span>
                    </div>
                    <Cover media={data.media.filter(m=>m.boat_id===b.id)} label={b.name}/>
                    <span className="badge boat-type-badge">{data.boat_types.find(t=>t.id===b.type_id)?.name||"Boot"}</span>
                    <h2>{b.name}</h2>
                    <div className="sail-number">{b.sail_number || "Segelnummer noch offen"}</div>
                    <p>
                      <MapPin size={14} />{" "}
                      {b.location || "Lagerplatz noch offen"}
                    </p>
                    <div className="boat-assignee">
                      {person(assignment(b.id)?.child_id)?.name ||
                        "Aktuell nicht zugeordnet"}
                    </div>
                    <div className="boat-bottom"><span>Boot & Fotos ansehen</span><ArrowRight size={17}/></div>
                  </button>
                ))}
              </div>
              {!boatList.length && (
                <Empty text="Keine passenden Boote gefunden." />
              )}
            </>
          )}
          {page === "shopping" && <ShoppingList items={data.shopping_items} boats={data.boats} profile={profile} refresh={load} openBoat={b=>setModal({type:"boat",row:b})}/>}
          {page === "profile" && <MyProfile person={data.people.find(p=>p.id===profile.person_id)} refresh={load}/>}
          {page === "chat" && <ChatConnections/>}
          {page === "regattas" && <Regattas regattas={data.regattas} media={data.media} groups={data.groups} manager={manager} refresh={load}/>}
          {page === "workshop" && (
            <>
              <Heading
                title="Unsere Werkstattliste"
                text="Was fehlt, was repariert wird und was schon erledigt ist."
                actions={
                  manager ? (
                    <Button onClick={() => setModal({ type: "job" })}>
                      <Plus size={17} /> Arbeit hinzufügen
                    </Button>
                  ) : null
                }
              />
              <div className="toolbar">
                <div className="tabs">
                  {[
                    ["all", "Offene Arbeiten"],
                    ["done", "Erledigt"],
                  ].map(([v, l]) => (
                    <button
                      key={v}
                      className={filter === v ? "selected" : ""}
                      onClick={() => setFilter(v)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <div className="search">
                  <Search size={17} />
                  <input
                    aria-label="Werkstatt durchsuchen"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Arbeit suchen …"
                  />
                </div>
              </div>
              <div className="panel jobs">
                {data.workshop
                  .filter(
                    (w) =>
                      w.done === (filter === "done") &&
                      (w.title + " " + w.note + " " + boatLabel(data.boats.find(b => b.id === w.boat_id)))
                        .toLowerCase().replace(/\s+/g, "")
                        .includes(query.toLowerCase().replace(/\s+/g, "")),
                  )
                  .map((w) => (
                    <div className="job" key={w.id}>
                      <div className="job-icon">
                        <Wrench size={20} />
                      </div>
                      <button
                        className="job-main"
                        onClick={() => setModal({ type: "job", row: w })}
                      >
                        <strong>{w.title}</strong>
                        <span>
                          {boatLabel(data.boats.find((b) => b.id === w.boat_id))} ·{" "}
                          {w.note || "Keine Notiz"}
                        </span>
                      </button>
                      <span className={w.done ? "badge green" : "badge amber"}>
                        {w.done ? "Erledigt" : "Offen"}
                      </span>
                      {manager && (
                        <button
                          className="icon"
                          aria-label={
                            w.done ? "Arbeit erneut öffnen" : "Arbeit erledigen"
                          }
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await write("workshop", {
                                id: w.id,
                                done: !w.done,
                              });
                            }, false)
                          }
                        >
                          <Check size={20} />
                        </button>
                      )}
                    </div>
                  ))}
                {!data.workshop.some((w) => w.done === (filter === "done")) && (
                  <Empty
                    text={
                      filter === "done"
                        ? "Noch keine erledigten Arbeiten."
                        : "Alles klar an Bord. Keine offenen Werkstattarbeiten."
                    }
                    icon={<Wrench size={30} />}
                  />
                )}
              </div>
            </>
          )}
          {page === "people" && (
            <>
              <Heading
                title="Menschen & Gruppen"
                text="Mitglieder, Kinder, Eltern und Trainer. Sicher miteinander verbunden."
                actions={
                  manager ? (
                    <Button onClick={() => setModal({ type: "person" })}>
                      <Plus size={17} /> Person hinzufügen
                    </Button>
                  ) : null
                }
              />
              <div className="toolbar">
                <div className="tabs">
                  {[["all", "Alle"], ...Object.entries(kinds)].map(([v, l]) => (
                    <button
                      className={filter === v ? "selected" : ""}
                      key={v}
                      onClick={() => setFilter(v)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <div className="search">
                  <Search size={17} />
                  <input
                    value={query}
                    aria-label="Kontakte suchen"
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Name suchen …"
                  />
                </div>
              </div>
              <div className="people-grid">
                {data.people
                  .filter(
                    (p) =>
                      (filter === "all" || p.kind === filter) &&
                      p.name.toLowerCase().includes(query.toLowerCase()),
                  )
                  .map((p) => (
                    <button
                      className="person-card"
                      key={p.id}
                      onClick={() => setModal({ type: "person", row: p })}
                    >
                      {p.kind === "child" && data.media.some(m=>m.person_id===p.id) ? <Cover media={data.media.filter(m=>m.person_id===p.id)} label={p.name} portrait/> : <div className="avatar">{p.name.slice(0, 1)}</div>}
                      <div>
                        <h3>{p.name}</h3>
                        <span>
                          {kinds[p.kind]} ·{" "}
                          {p.kind === "trainer"
                            ? data.trainer_groups
                                .filter((t) => t.trainer_id === p.id)
                                .map((t) => group(t.group_id))
                                .join(", ") || "Keine Gruppe"
                            : group(p.group_id)}
                        </span>
                        {p.email && (
                          <p>
                            <Mail size={14} />
                            {p.email}
                          </p>
                        )}
                        {p.phone && (
                          <p>
                            <Phone size={14} />
                            {p.phone}
                          </p>
                        )}
                      </div>
                      <ChevronRight size={18} />
                    </button>
                  ))}
              </div>
              {!data.people.length && (
                <Empty text="Noch keine Personen angelegt. Es sind keine echten Beispieldaten hinterlegt." />
              )}
              {manager && (
                <section className="panel groups">
                  <div className="panel-heading">
                    <div>
                      <h2>Trainingsgruppen</h2>
                      <p>Auch Untergruppen können ergänzt werden.</p>
                    </div>
                    <Button
                      secondary
                      onClick={() => setModal({ type: "group" })}
                    >
                      <Plus size={16} /> Gruppe
                    </Button>
                  </div>
                  <div className="group-list">
                    {data.groups.map((g) => (
                      <button
                        className="group-pill"
                        key={g.id}
                        onClick={() => setModal({ type: "group", row: g })}
                      >
                        {g.name}
                        {g.parent_id && (
                          <small>Untergruppe von {group(g.parent_id)}</small>
                        )}
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          {page === "calendar" && (
            <>
              <Heading
                title="Gemeinsam aufs Wasser"
                text="Trainings und Regatten für deine Gruppen. Alle Zeiten: Europe/Berlin."
                actions={
                  manager || trainer ? (
                    <Button onClick={() => setModal({ type: "event" })}>
                      <Plus size={17} /> Termin anlegen
                    </Button>
                  ) : null
                }
              />
              <div className="toolbar">
                <div className="month-picker">
                  <button
                    className="icon"
                    aria-label="Voriger Monat"
                    onClick={() =>
                      setMonth(
                        new Date(month.getFullYear(), month.getMonth() - 1, 1),
                      )
                    }
                  >
                    <ChevronLeft />
                  </button>
                  <h2>
                    {month.toLocaleDateString("de-DE", {
                      month: "long",
                      year: "numeric",
                    })}
                  </h2>
                  <button
                    className="icon"
                    aria-label="Nächster Monat"
                    onClick={() =>
                      setMonth(
                        new Date(month.getFullYear(), month.getMonth() + 1, 1),
                      )
                    }
                  >
                    <ChevronRight />
                  </button>
                </div>
                <div className="calendar-filters">
                  <select
                    aria-label="Gruppe filtern"
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value)}
                  >
                    <option value="all">Alle Gruppen</option>
                    {data.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Terminart filtern"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                  >
                    <option value="all">Alle Terminarten</option>
                    {Object.entries(eventTypes).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <div className="tabs">
                    {[
                      ["month", "Monat"],
                      ["list", "Liste"],
                    ].map(([v, l]) => (
                      <button
                        key={v}
                        className={calendarView === v ? "selected" : ""}
                        onClick={() => setCalendarView(v)}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {calendarView === "month" ? (
                <div className="calendar">
                  <div className="weekdays">
                    {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((v) => (
                      <span key={v}>{v}</span>
                    ))}
                  </div>
                  <div className="calendar-grid">
                    {Array.from({ length: 42 }, (_, i) => {
                      const d = new Date(
                        month.getFullYear(),
                        month.getMonth(),
                        i - ((month.getDay() + 6) % 7) + 1,
                      );
                      const events = currentMonthEvents.filter(
                        (e) =>
                          berlinDate(e.starts_at) ===
                          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
                      );
                      return (
                        <div
                          key={i}
                          className={
                            "calendar-day " +
                            (d.getMonth() !== month.getMonth()
                              ? "muted "
                              : "") +
                            (d.toDateString() === new Date().toDateString()
                              ? "is-today"
                              : "")
                          }
                        >
                          <span>{d.getDate()}</span>
                          {events.map((e) => (
                            <button
                              className={"calendar-event " + e.kind}
                              key={e.id}
                              onClick={() =>
                                setModal({ type: "event", row: e })
                              }
                            >
                              {e.status==="cancelled"?"Abgesagt · ":""}{time(e.starts_at)} {e.title}
                              <small>{group(e.group_id)}</small>
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="panel">
                  {currentMonthEvents.map((e) => (
                    <EventCard
                      key={e.id}
                      e={e}
                      groupName={group(e.group_id)}
                      onClick={() => setModal({ type: "event", row: e })}
                    />
                  ))}
                  {!currentMonthEvents.length && (
                    <Empty
                      text="In diesem Monat sind noch keine Termine eingetragen."
                      icon={<CalendarDays size={30} />}
                    />
                  )}
                </div>
              )}
            </>
          )}
          {page === "privacy" && (
            <>
              <Heading
                title="Datenschutzhinweise"
                text="Verantwortungsvoll mit Vereinsdaten umgehen."
              />
              <section className="panel prose">
                <h2>Verantwortlicher</h2>
                <p>
                  Rhein-Main-Donau-Segelclub e.V., Keramikstr. 7, 82211
                  Herrsching. Kontakt:{" "}
                  {data.settings[0]?.privacy_contact ||
                    "über die Jugendleitung oder die Kontaktangaben auf rmdsc.de."}
                </p>
                <h2>Zweck und Umfang</h2>
                <p>
                  Wir verarbeiten Namen, Gruppen, E-Mail-Adressen,
                  Telefonnummern, Familien- und Bootszuordnungen für die
                  Organisation der Jugendarbeit. Konten dienen dem persönlichen,
                  sicheren Zugang. Boots- und Schadensfotos zeigen Material. Kinderfotos und Regatta-Alben werden nur mit den nötigen Einwilligungen eingestellt. Kinderfotos sehen die eigene Familie und zuständige Trainer; Regatta-Alben sind nach Gruppen geschützt.
                </p>
                <h2>Zugriff und Speicherung</h2>
                <p>
                  Eltern sehen die Daten ihrer Familie und zuständige Trainer.
                  Trainer sehen die für ihre Gruppen nötigen Kontakte. Admins
                  und Jugendleitung verwalten die Jugendarbeit. Daten und Fotos
                  liegen geschützt bei Cloudflare. Passwort-E-Mails versendet Resend; dafür werden die E-Mail-Adresse und der kurzlebige Reset-Link an den Maildienst übermittelt. Passwörter werden nur
                  gehasht gespeichert. Die Anmeldung gilt bis zu 14 Tage auf
                  diesem Gerät, Abmelden beendet sie sofort. Es gibt keine
                  Analyse- oder Werbetracker.
                </p>
                <h2>Freiwillige ChatGPT-Verbindung</h2><p>Du kannst dein persönliches Konto ausdrücklich mit ChatGPT verbinden. OpenAI verarbeitet dann die im Chat angefragten Daten im Rahmen deiner Kontorechte. Die Freigabe kannst du unter ChatGPT jederzeit widerrufen; ein Passwortwechsel beendet bestehende Chat-Zugänge. Trainingsanmeldungen, Anwesenheit, persönliche Benachrichtigungen und Einkaufsbedarf werden für die Vereinsorganisation gespeichert.</p>
                <h2>Auskunft, Berichtigung und Löschung</h2>
                <p>
                  Wende dich für Auskunft, Datenexport, Berichtigung oder
                  Löschung an die Jugendleitung. Die regelmäßige Prüfung der
                  Aufbewahrung erfolgt nach{" "}
                  {data.settings[0]?.retention_months || 24} Monaten. Gesetzlich
                  erforderliche Nachweise können gesondert aufbewahrt werden.
                </p>
                {data.settings[0]?.privacy_text ? (
                  <p className="preserve">{data.settings[0].privacy_text}</p>
                ) : (
                  <div className="notice">
                    Vor Vereinsbetrieb ergänzt der Admin Rechtsgrundlage,
                    eingesetzte Dienstleister, Speicherregion,
                    Aufbewahrungsregeln und zuständige Aufsichtsbehörde in den
                    Einstellungen.
                  </div>
                )}
              </section>
            </>
          )}
          {page === "settings" && isAdmin && (
            <>
              <Heading
                title="Vereinsverwaltung"
                text="Konten, Rollen und Datenschutz zentral pflegen."
              />
              <OperationsPanel/>
              <GroupInvites/>
              <section className="panel admin-roster"><h2>Wer hat Adminrechte?</h2><p className="subtle">Aktive Admins können Konten, Rollen und Einstellungen verwalten. Das eigene Konto bleibt geschützt.</p><div className="admin-chips">{accounts.filter(a=>a.role==='admin'&&a.active).map(a=><span className="badge" key={a.id}><ShieldCheck size={15}/>{a.people?.name||a.email}{a.id===profile.id?' · Du':''}</span>)}</div></section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Mitgliederkonten & Rollen</h2>
                  <div className="actions">
                    <Button
                      secondary
                      onClick={() =>
                        run(
                          async () =>
                            setAccounts(
                              (await admin({ action: "accounts" })).accounts,
                            ),
                          false,
                        )
                      }
                    >
                      Konten laden
                    </Button>
                    <Button onClick={() => setModal({ type: "invite" })}>
                      <Plus size={16} /> Einladen
                    </Button>
                  </div>
                </div>
                {accounts.map((a) => (
                  <div className="account" key={a.id}>
                    <div>
                      <strong>{a.people?.name || a.email}</strong>
                      <small>{a.email}</small>
                    </div>
                    <span className="badge">
                      {roleNames[a.role]} ·{" "}
                      {!a.active
                        ? "gesperrt"
                        : a.ready
                          ? "aktiv"
                          : "Einladung offen"}
                    </span>
                    <Button
                      secondary
                      onClick={() =>
                        run(async () => {
                          const r = await admin({ action: "link", id: a.id });
                          setLink({ url: r.link, email: a.email, invite: !a.ready });
                        }, false)
                      }
                    >
                      Link erzeugen
                    </Button>
                    {a.id !== profile.id && (
                      <Button
                        secondary
                        onClick={() => setModal({ type: "account", row: a })}
                      >
                        Verwalten
                      </Button>
                    )}
                  </div>
                ))}
                <p className="subtle">
                  Sperren entzieht sofort den Datenzugriff, auch bei bestehender
                  Anmeldung. "Link erzeugen" ersetzt vergessene Passwörter und
                  abgelaufene Einladungen.
                </p>
              </section>
              <section className="panel settings-panel">
                <h2>Datenschutz & Aufbewahrung</h2>
                <Button
                  secondary
                  onClick={() =>
                    setModal({ type: "settings", row: data.settings[0] })
                  }
                >
                  Einstellungen bearbeiten
                </Button>
                <p>
                  Der Verein bleibt verantwortlich für Datenschutz, Backups und
                  die regelmäßige Löschprüfung. Eine Betriebsanleitung liegt im
                  Projekt.
                </p>
              </section>
            </>
          )}
        </main>
        <footer>
          RMDSC · Jugend an Bord <span>Herrsching am Ammersee</span>
        </footer>
      </div>
      <nav className="bottom-nav">
        {["home", "boats", "workshop", "calendar", "people"].map((p) => {
          const Icon = icons[p];
          return (
            <button
              key={p}
              className={page === p ? "active" : ""}
              onClick={() => nav(p)}
            >
              <Icon size={21} />
              <span>
                {p === "people"
                  ? "Kontakte"
                  : p === "boats"
                    ? "Boote"
                    : names[p]}
              </span>
            </button>
          );
        })}
      </nav>
      {toast && (
        <div
          className={"toast " + (toast.startsWith("Fehler") ? "error" : "")}
          role="status"
        >
          <span>{toast}</span>
          <button aria-label="Hinweis schließen" onClick={() => setToast("")}>
            <X size={17} />
          </button>
        </div>
      )}
      {modal && (
        <Editor
          key={`${modal.type}:${modal.row?.id || "new"}`}
          error={toast.startsWith("Fehler:") ? toast : ""}
          modal={modal}
          close={() => setModal(null)}
          data={data}
          profile={profile}
          manager={manager}
          busy={busy}
          run={run}
          write={write}
          remove={remove}
          setModal={setModal}
          setToast={setToast}
          showLink={setLink}
          person={person}
          group={group}
        />
      )}
      {link && <LinkDialog link={link} close={() => setLink(null)} />}
    </div>
  );
}
type AccountLink = { url: string; email: string; invite: boolean };
// Einladungs- und Passwortlinks verschickt der Admin selbst, per Mail aus dem
// eigenen Postfach oder per Messenger. So landen sie nicht im Spam.
function LinkDialog({ link, close }: { link: AccountLink; close: () => void }) {
  const [copied, setCopied] = useState(false);
  const subject = link.invite
    ? "Einladung: RMDSC Jugend an Bord"
    : "Neues Passwort: RMDSC Jugend an Bord";
  const text = link.invite
    ? `Hallo,\n\ndu bist zum Jugendbereich des RMDSC eingeladen. Über diesen Link legst du dein persönliches Passwort fest:\n\n${link.url}\n\nDer Link ist einmal gültig und läuft nach 7 Tagen ab.`
    : `Hallo,\n\nüber diesen Link legst du ein neues Passwort für den RMDSC-Jugendbereich fest:\n\n${link.url}\n\nDer Link ist einmal gültig und läuft nach einer Stunde ab.`;
  return (
    <Modal title={link.invite ? "Einladungslink" : "Link für neues Passwort"} close={close}>
      <p>
        Diesen Link an <strong>{link.email || "die Person"}</strong> schicken.
        Er ist nur einmal gültig.
      </p>
      <Field label="Link">
        <input readOnly value={link.url} onFocus={(e) => e.target.select()} />
      </Field>
      <div className="form-actions">
        <Button
          onClick={() =>
            navigator.clipboard
              .writeText(link.url)
              .then(() => setCopied(true))
              .catch(() => setCopied(false))
          }
        >
          <Check size={16} /> {copied ? "Kopiert" : "Link kopieren"}
        </Button>
        <a
          className="btn secondary"
          href={`mailto:${encodeURIComponent(link.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}
        >
          <Mail size={16} /> Per E-Mail senden
        </a>
      </div>
    </Modal>
  );
}
function Heading({
  title,
  text,
  actions,
}: {
  title: string;
  text: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">RMDSC JUGEND</p>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {actions}
    </div>
  );
}
function Stat({
  label,
  value,
  icon,
  note,
  onClick,
}: {
  label: string;
  value: number;
  icon: ReactNode;
  note: string;
  onClick: () => void;
}) {
  return (
    <button className="stat" onClick={onClick}>
      <div>
        <span>{label}</span>
        <div className="stat-icon">{icon}</div>
      </div>
      <strong>{String(value).padStart(2, "0")}</strong>
      <small>{note}</small>
    </button>
  );
}
function Empty({ text, icon }: { text: string; icon?: ReactNode }) {
  return (
    <div className="empty">
      {icon || <Anchor size={27} />}
      <p>{text}</p>
    </div>
  );
}
function EventCard({
  e,
  groupName,
  onClick,
}: {
  e: Row;
  groupName: string;
  onClick: () => void;
}) {
  return (
    <button className={"event-card"+(e.status==="cancelled"?" is-cancelled":"")} onClick={onClick}>
      <div className="event-date">
        <span>
          {new Date(e.starts_at).toLocaleDateString("de-DE", {
            month: "short",
            timeZone: "Europe/Berlin",
          })}
        </span>
        <strong>
          {new Date(e.starts_at).toLocaleDateString("de-DE", {
            day: "2-digit",
            timeZone: "Europe/Berlin",
          })}
        </strong>
      </div>
      <div>
        <span className="event-kind">
          {groupName} · {eventTypes[e.kind]}
        </span>
        <h3>{e.status==="cancelled"&&<span className="badge amber">Abgesagt</span>} {e.title}</h3>
        <p>
          {time(e.starts_at)}–{time(e.ends_at)} ·{" "}
          {e.location || "Ort noch offen"}
        </p>
      </div>
      <ChevronRight size={16} />
    </button>
  );
}
type EditorProps = {
  error: string;
  modal: { type: string; row?: Row };
  close: () => void;
  data: Data;
  profile: Row;
  manager: boolean;
  busy: boolean;
  run: (f: () => Promise<void>, close?: boolean) => Promise<void>;
  write: (table: string, row: any) => Promise<string>;
  remove: (table: string, id: string) => Promise<void>;
  setModal: (v: { type: string; row?: Row } | null) => void;
  setToast: (v: string) => void;
  showLink: (v: AccountLink) => void;
  person: (id: string) => Row | undefined;
  group: (id: string) => string;
};
function Editor({
  error,
  modal,
  close,
  data,
  profile,
  manager,
  busy,
  run,
  write,
  remove,
  setModal,
  setToast,
  showLink,
  person,
  group,
}: EditorProps) {
  const t = modal.type;
  const r = t==="event"&&modal.row?.id ? data.events.find(e=>e.id===modal.row!.id)||modal.row : modal.row;
  const [tab, setTab] = useState("check");
  const [kind, setKind] = useState(r?.kind || "child");
  const [eventGroup, setEventGroup] = useState(r?.group_id || "");
  const [partCondition, setPartCondition] = useState(r?.condition || "ok");
  const ownEvent =
    manager ||
    (profile.role === "trainer" && (!r || r.trainer_id === profile.person_id));
  const editable =
    manager ||
    (t === "event" && ownEvent) ||
    t === "account" ||
    t === "settings";
  const titles: Record<string, string> = {
    boat: boatLabel(r),
    newboat:"Boot anlegen",
    boattype:"Bootstyp anlegen",
    part: r?.name || "Teil prüfen",
    person: r?.name || "Person anlegen",
    group: r?.name || "Gruppe anlegen",
    event: r?.title || "Termin anlegen",
    job: r?.title || "Werkstattarbeit anlegen",
    assignment: "Kind einem Boot zuordnen",
    invite: "Persönliches Konto einladen",
    account: "Nutzerkonto verwalten",
    settings: "Datenschutz einstellen",
  };
  const related =
    r?.kind === "child"
      ? data.guardians
          .filter((g) => g.child_id === r.id)
          .map((g) => g.guardian_id)
      : data.guardians
          .filter((g) => g.guardian_id === r?.id)
          .map((g) => g.child_id);
  const trainerGroupIds = data.trainer_groups
    .filter((g) => g.trainer_id === r?.id)
    .map((g) => g.group_id);
  function value(f: FormData, k: string) {
    return String(f.get(k) || "");
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(async () => {
      if (t === "boat") {
        const payload = {
          id: r!.id,
          number: Number(value(f, "number")),
          name: value(f, "name"),
          sail_number: value(f, "sail_number"),
          location: value(f, "location"),
          season: Number(value(f, "season")),
        };
        await write("boats", payload);

      }
      if(t==="newboat") await write("boats",{name:value(f,"name"),number:Number(value(f,"number")),type_id:value(f,"type_id"),sail_number:value(f,"sail_number"),location:value(f,"location"),season:Number(new Date().getFullYear())});
      if(t==="boattype") await write("boat_types",{name:value(f,"name"),parts:value(f,"parts").split("\n").map(s=>s.trim()).filter(Boolean)});
      if (t === "part")
        await write("parts", {
          id: r!.id,
          condition: partCondition,
          note: value(f, "note"),
        });
      if (t === "person") {
        await api("/api/person", {
          payload: {
            id: r?.id || "",
            kind,
            first_name: value(f,"first_name"),
            last_name: value(f,"last_name"),
            email: value(f, "email"),
            phone: value(f, "phone"),
            group_id: value(f, "group_id"),
          },
          related_ids: f.getAll("related"),
          group_ids: f.getAll("trainer_groups"),
        });
      }
      if (t === "group")
        await write("groups", {
          id: r?.id,
          name: value(f, "name"),
          parent_id: value(f, "parent_id") || null,
        });
      if (t === "assignment")
        await write("assignments", {
          id: r?.id,
          boat_id: value(f, "boat_id"),
          child_id: value(f, "child_id"),
          starts_on: value(f, "starts_on"),
          ends_on: value(f, "ends_on"),
        });
      if (t === "job")
        await write("workshop", {
          id: r?.id,
          boat_id: value(f, "boat_id"),
          title: value(f, "title"),
          note: value(f, "note"),
          done: f.has("done"),
        });
      if (t === "event") {
        const start = berlinISO(value(f, "date"), value(f, "start"));
        const end = berlinISO(value(f, "end_date"), value(f, "end"));
        if (end <= start)
          throw new Error("Das Ende muss nach dem Beginn liegen.");
        await write("events", {
          id: r?.id,
          title: value(f, "title"),
          starts_at: start,
          ends_at: end,
          location: value(f, "location"),
          group_id: eventGroup,
          trainer_id: value(f, "trainer_id"),
          kind: value(f, "kind"),
        });
      }
      if (t === "invite") {
        const result = await admin({
          action: "invite",
          person_id: value(f, "person_id"),
          role: value(f, "role"),
        });
        showLink({ url: result.link, email: result.email, invite: true });
      }
      if (t === "account")
        await admin({
          action: "update",
          id: r!.id,
          role: value(f, "role"),
          active: f.has("active"),
        });
      if (t === "settings")
        await write("settings", {
          id: true,
          privacy_contact: value(f, "privacy_contact"),
          privacy_text: value(f, "privacy_text"),
          retention_months: Number(value(f, "retention_months")),
        });
    });
  }
  const parentOptions = data.people.filter(
    (p) => p.kind === (kind === "child" ? "guardian" : "child"),
  );
  const assignmentForChild =
    r && data.assignments.filter((a) => a.child_id === r.id);
  return (
    <Modal title={titles[t]} close={close}>
      {(t === "part" || t === "job") && r?.boat_id && (
        <p className="subtle">{boatLabel(data.boats.find(b => b.id === r.boat_id))}</p>
      )}
      {t === "event" && r?.id && <EventStatusPanel event={r} profile={profile} refresh={()=>run(async()=>{},false)} onDeleted={close}/>}
      {t === "event" && r?.id && <TrainingSignup event={r} people={data.people} groups={data.groups} registrations={data.training_registrations} profile={profile} guardians={data.guardians} refresh={()=>run(async()=>{},false)}/>}
      {t === "event" && r?.id && <AttendancePanel event={r} people={data.people} groups={data.groups} attendance={data.training_attendance} profile={profile} refresh={()=>run(async()=>{},false)}/>}
      {t === "boat" && r ? (
        <>
          <div className="detail-summary">
            <span className="badge">{data.boat_types.find(t=>t.id===r.type_id)?.name||"Boot"} · #{r.number}</span>
            <span>
              <MapPin size={15} />
              {r.location || "Lagerplatz offen"}
            </span>
            <span>Saison {r.season}</span>
          </div>
          <div className="tabs detail-tabs">
            {[
              ["check", "Boot & Fotos"],
              ["parts", "Teile & Schäden"],
              ["assign", "Zuordnung"],
              ["shopping", "Einkauf"],
            ].map(([v, l]) => (
              <button
                key={v}
                className={tab === v ? "selected" : ""}
                onClick={() => setTab(v)}
              >
                {l}
              </button>
            ))}
          </div>
          {tab === "check" && (
            <>
            <form onSubmit={submit}>
              <fieldset disabled={!manager || busy}>
                <div className="form-grid">
                  <Field label="Interne Bootsnummer">
                    <input
                      name="number"
                      required
                      type="number"
                      min="1"
                      defaultValue={r.number}
                    />
                  </Field>
                  <Field label="Name">
                    <input
                      name="name"
                      required
                      maxLength={80}
                      defaultValue={r.name}
                    />
                  </Field>
                  <Field label="Segelnummer (optional)">
                    <input
                      name="sail_number"
                      type="text"
                      maxLength={16}
                      pattern="([Gg][Ee][Rr][ ]*)?[0-9]{5,6}"
                      title="GER und fünf oder sechs Ziffern, z. B. GER 12345. Auch nur die Ziffern sind möglich."
                      placeholder="GER 12345 oder GER 123456"
                      autoCapitalize="characters"
                      spellCheck={false}
                      onBlur={(event) => {
                        const normalized = normalizeSailNumber(event.currentTarget.value);
                        if (normalized !== null) event.currentTarget.value = normalized;
                      }}
                      defaultValue={r.sail_number || ""}
                    />
                  </Field>
                  <Field label="Lagerplatz">
                    <input name="location" defaultValue={r.location} />
                  </Field>
                  <Field label="Saison">
                    <input
                      name="season"
                      type="number"
                      min="2000"
                      max="2200"
                      defaultValue={r.season}
                    />
                  </Field>
                </div>

              </fieldset>
              {manager && (
                <div className="form-actions">
                  <Button type="submit" disabled={busy}>
                    {busy ? "Speichern …" : "Boot speichern"}
                  </Button>
                </div>
              )}
            </form>
            <MediaPanel target={{boat_id:r.id}} media={data.media.filter(m=>m.boat_id===r.id)} manager={manager} refresh={()=>run(async()=>{},false)} title="Bootsbilder"/>
            </>
          )}
          {tab === "shopping" && <ShoppingList items={data.shopping_items} boats={data.boats} profile={profile} refresh={()=>run(async()=>{},false)} boatId={r.id}/>}
          {tab === "parts" && (
            <>
              <p className="subtle">
                Fehlende oder beschädigte Teile landen automatisch auf der
                Werkstattliste.
              </p>
              <div className="parts-list">
                {data.parts
                  .filter((p) => p.boat_id === r.id)
                  .sort((a,b)=>{
                    const template=data.boat_types.find(t=>t.id===r.type_id)?.parts||[];
                    const rank=(name:string)=>{const i=template.indexOf(name);return i<0?999:i};
                    return rank(a.name)-rank(b.name);
                  })
                  .map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setModal({ type: "part", row: p })}
                    >
                      <span>
                        <strong>{p.name}</strong>
                        {p.note && <small>{p.note}</small>}
                      </span>
                      <span
                        className={
                          p.condition === "ok" ? "badge green" : "badge amber"
                        }
                      >
                        {conditions[p.condition]}
                      </span>
                      <Camera size={16} />
                      <ChevronRight size={16} />
                    </button>
                  ))}
              </div>
              <Photos
                boatId={r.id}
                photos={data.photos.filter(
                  (p) => p.boat_id === r.id && !p.part_id && !p.workshop_id,
                )}
                manager={manager}
                run={run}
                setToast={setToast}
              />
            </>
          )}
          {tab === "assign" && (
            <>
              <h3>Kind & Zuordnungszeitraum</h3>
              {data.assignments
                .filter((a) => a.boat_id === r.id)
                .map((a) => (
                  <div className="assignment" key={a.id}>
                    <div>
                      <strong>{person(a.child_id)?.name || "Kind"}</strong>
                      <small>
                        {date(a.starts_on)} bis {date(a.ends_on)}
                      </small>
                    </div>
                    {manager && (
                      <button
                        className="text-btn"
                        onClick={() => setModal({ type: "assignment", row: a })}
                      >
                        Bearbeiten
                      </button>
                    )}
                  </div>
                ))}
              {!data.assignments.some((a) => a.boat_id === r.id) && (
                <Empty text="Noch keinem Kind zugeordnet." />
              )}
              {manager && (
                <Button
                  onClick={() =>
                    setModal({
                      type: "assignment",
                      row: { id: "", boat_id: r.id },
                    })
                  }
                >
                  <Plus size={16} /> Zuordnung anlegen
                </Button>
              )}
            </>
          )}
        </>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={!editable || busy}>
      {t === "part" && r && (
              <>
                <div className="condition-options">
                  {Object.entries(conditions).map(([v, l]) => (
                    <label
                      key={v}
                      className={partCondition === v ? "chosen" : ""}
                    >
                      <input
                        name="condition"
                        type="radio"
                        value={v}
                        checked={partCondition === v}
                        onChange={() => setPartCondition(v)}
                      />
                      {l}
                    </label>
                  ))}
                </div>
                <Field label="Kurze Notiz">
                  <textarea
                    name="note"
                    rows={3}
                    maxLength={1000}
                    defaultValue={r.note}
                    placeholder="Was fehlt oder muss gemacht werden?"
                  />
                </Field>
              </>
            )}
            {t === "newboat" && <><div className="form-grid"><Field label="Bootsname"><input name="name" required maxLength={80} placeholder="Zum Beispiel ILCA 1"/></Field><Field label="Interne Bootsnummer"><input name="number" type="number" min="1" required defaultValue={Math.max(0,...data.boats.map(b=>b.number))+1}/></Field></div><Field label="Bootstyp"><select name="type_id" required defaultValue="opti">{data.boat_types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field><Field label="Segelnummer (optional)"><input name="sail_number" maxLength={16} pattern="([Gg][Ee][Rr][ ]*)?[0-9]{5,6}" placeholder="GER 123456"/></Field><Field label="Lagerplatz"><input name="location"/></Field><p className="subtle">Die passende Teileliste wird aus dem Bootstyp übernommen. Fotos ergänzt du anschließend im Boot.</p></>}
            {t === "boattype" && <><Field label="Bezeichnung des Bootstyps"><input name="name" required maxLength={80} placeholder="Zum Beispiel 420er"/></Field><Field label="Teileliste (eine Bezeichnung pro Zeile)"><textarea name="parts" rows={7} required defaultValue={['Rumpf','Segel','Mast','Baum','Schwert','Ruder','Leinen'].join('\n')}/></Field><p className="subtle">Neue Boote dieses Typs erhalten diese Teileliste.</p></>}
            {t === "person" && (
              <>
                <Field label="Personentyp">
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    disabled={!!r}
                  >
                    {Object.entries(kinds).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="form-grid"><Field label="Vorname"><input name="first_name" required maxLength={60} defaultValue={r?.first_name}/></Field><Field label="Nachname"><input name="last_name" required maxLength={60} defaultValue={r?.last_name}/></Field></div>
                <div className="form-grid">
                  <Field label="E-Mail-Adresse">
                    <input name="email" type="email" defaultValue={r?.email} />
                  </Field>
                  <Field label="Telefonnummer">
                    <input name="phone" type="tel" defaultValue={r?.phone} />
                  </Field>
                </div>
                <Field label="Hauptgruppe">
                  <select name="group_id" defaultValue={r?.group_id || ""}>
                    <option value="">Ohne Gruppe</option>
                    {data.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </Field>
                {kind === "member" ? <p className="subtle">Vereinsmitglied ohne Eltern- oder Trainerzuordnung. Kontorollen werden separat verwaltet.</p> : kind !== "trainer" ? (
                  <>
                    <h3>
                      {kind === "child"
                        ? "Erziehungsberechtigte"
                        : "Zugehörige Kinder"}
                    </h3>
                    <div className="option-list">
                      {parentOptions.map((p) => (
                        <label key={p.id}>
                          <input
                            type="checkbox"
                            name="related"
                            value={p.id}
                            defaultChecked={related.includes(p.id)}
                          />
                          {p.name}
                        </label>
                      ))}
                      {!parentOptions.length && (
                        <p>
                          Zuerst {kind === "child" ? "Eltern" : "Kinder"} als
                          Personen anlegen.
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <h3>Trainingsgruppen</h3>
                    <div className="option-list">
                      {data.groups.map((g) => (
                        <label key={g.id}>
                          <input
                            type="checkbox"
                            name="trainer_groups"
                            value={g.id}
                            defaultChecked={trainerGroupIds.includes(g.id)}
                          />
                          {g.name}
                        </label>
                      ))}
                    </div>
                  </>
                )}
                {kind === "child" &&
                  assignmentForChild?.map((a) => (
                    <div className="assignment" key={a.id}>
                      <div>
                        <strong>
                          {boatLabel(data.boats.find((b) => b.id === a.boat_id))}
                        </strong>
                        <small>
                          {date(a.starts_on)}–{date(a.ends_on)}
                        </small>
                      </div>
                    </div>
                  ))}
              </>
            )}
            {t === "group" && (
              <>
                <Field label="Gruppenname">
                  <input
                    name="name"
                    required
                    maxLength={80}
                    defaultValue={r?.name}
                  />
                </Field>
                <Field label="Übergeordnete Gruppe">
                  <select name="parent_id" defaultValue={r?.parent_id || ""}>
                    <option value="">Keine · Hauptgruppe</option>
                    {data.groups
                      .filter((g) => g.id !== r?.id)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                  </select>
                </Field>
              </>
            )}
            {t === "assignment" && (
              <>
                <Field label="Boot">
                  <select
                    name="boat_id"
                    required
                    defaultValue={r?.boat_id || ""}
                  >
                    <option value="" disabled>
                      Boot wählen
                    </option>
                    {data.boats.map((b) => (
                      <option key={b.id} value={b.id}>
                        {boatLabel(b)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Kind">
                  <select
                    name="child_id"
                    required
                    defaultValue={r?.child_id || ""}
                  >
                    <option value="" disabled>
                      Kind wählen
                    </option>
                    {data.people
                      .filter((p) => p.kind === "child")
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <div className="form-grid">
                  <Field label="Von">
                    <input
                      name="starts_on"
                      type="date"
                      required
                      defaultValue={
                        r?.starts_on || berlinDate(new Date().toISOString())
                      }
                    />
                  </Field>
                  <Field label="Bis">
                    <input
                      name="ends_on"
                      type="date"
                      required
                      defaultValue={r?.ends_on}
                    />
                  </Field>
                </div>
                <p className="subtle">
                  Gleichzeitige Zuordnungen von Kind oder Boot werden
                  verhindert.
                </p>
              </>
            )}
            {t === "job" && (
              <>
                <Field label="Boot">
                  <select
                    name="boat_id"
                    required
                    defaultValue={r?.boat_id || ""}
                  >
                    <option value="" disabled>
                      Boot wählen
                    </option>
                    {data.boats.map((b) => (
                      <option key={b.id} value={b.id}>
                        {boatLabel(b)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Werkstattarbeit">
                  <input
                    name="title"
                    required
                    maxLength={200}
                    defaultValue={r?.title}
                  />
                </Field>
                <Field label="Notiz">
                  <textarea name="note" rows={3} defaultValue={r?.note} />
                </Field>
                <label className="checkbox">
                  <input type="checkbox" name="done" defaultChecked={r?.done} />{" "}
                  Erledigt
                </label>
                {!r && (
                  <p className="subtle">
                    Nach dem Speichern kannst du die Arbeit erneut öffnen und
                    Fotos ergänzen.
                  </p>
                )}
              </>
            )}
            {t === "event" && (
              <>
                <Field label="Titel">
                  <input
                    name="title"
                    required
                    maxLength={160}
                    defaultValue={r?.title}
                  />
                </Field>
                <div className="form-grid">
                  <Field label="Startdatum">
                    <input
                      name="date"
                      type="date"
                      required
                      defaultValue={
                        r
                          ? berlinDate(r.starts_at)
                          : berlinDate(new Date().toISOString())
                      }
                    />
                  </Field>
                  <Field label="Enddatum">
                    <input
                      name="end_date"
                      type="date"
                      required
                      defaultValue={
                        r
                          ? berlinDate(r.ends_at)
                          : berlinDate(new Date().toISOString())
                      }
                    />
                  </Field>
                  <Field label="Startzeit (Berlin)">
                    <input
                      name="start"
                      type="time"
                      required
                      defaultValue={r ? time(r.starts_at) : "10:00"}
                    />
                  </Field>
                  <Field label="Endzeit (Berlin)">
                    <input
                      name="end"
                      type="time"
                      required
                      defaultValue={r ? time(r.ends_at) : "12:00"}
                    />
                  </Field>
                </div>
                <Field label="Ort">
                  <input name="location" required defaultValue={r?.location} />
                </Field>
                <div className="form-grid">
                  <Field label="Terminart">
                    <select name="kind" defaultValue={r?.kind || "training"}>
                      {Object.entries(eventTypes).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Gruppe">
                    <select
                      required
                      value={eventGroup}
                      onChange={(e) => setEventGroup(e.target.value)}
                    >
                      <option value="" disabled>
                        Gruppe wählen
                      </option>
                      {data.groups
                        .filter(
                          (g) =>
                            g.id === r?.group_id ||
                            manager ||
                            isTrainerGroup(g.id, profile.person_id, data),
                        )
                        .map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                </div>
                <Field label="Zuständiger Trainer">
                  <select
                    name="trainer_id"
                    required
                    defaultValue={
                      r?.trainer_id ||
                      (profile.role === "trainer" ? profile.person_id : "")
                    }
                  >
                    <option value="" disabled>
                      Trainer wählen
                    </option>
                    {data.people
                      .filter(
                        (p) =>
                          p.kind === "trainer" &&
                          (p.id === r?.trainer_id ||
                            ((manager || p.id === profile.person_id) &&
                              isTrainerGroup(eventGroup, p.id, data))),
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </Field>
                {r?.trainer_id && (
                  <div className="contact-links">
                    <strong>{person(r.trainer_id)?.name}</strong>
                    {person(r.trainer_id)?.email && (
                      <a href={"mailto:" + person(r.trainer_id)?.email}>
                        <Mail size={16} /> {person(r.trainer_id)?.email}
                      </a>
                    )}
                    {person(r.trainer_id)?.phone && (
                      <a href={"tel:" + person(r.trainer_id)?.phone}>
                        <Phone size={16} /> {person(r.trainer_id)?.phone}
                      </a>
                    )}
                  </div>
                )}
              </>
            )}
            {t === "invite" && (
              <>
                <p>
                  Die App erzeugt einen einmaligen Einladungslink. Du schickst
                  ihn der Person per E-Mail oder Messenger, sie legt darüber
                  selbst ihr Passwort fest.
                </p>
                <Field label="Person">
                  <select required name="person_id" defaultValue={r?.id || ""}>
                    <option value="">Person mit E-Mail wählen</option>
                    {data.people
                      .filter((p) => p.kind !== "child" && p.email)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} · {p.email}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Kontorolle">
                  <select name="role" defaultValue="parent">
                    {Object.entries(roleNames)
                      .filter(
                        ([v]) => profile.role === "admin" || v === "parent",
                      )
                      .map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                  </select>
                </Field>
              </>
            )}
            {t === "account" && r && (
              <>
                <p>
                  {r.people?.name} · {r.people?.email}
                </p>
                <Field label="Kontorolle">
                  <select name="role" defaultValue={r.role}>
                    {Object.entries(roleNames).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
                <label className="checkbox">
                  <input
                    name="active"
                    type="checkbox"
                    defaultChecked={r.active}
                  />{" "}
                  Zugang aktiv
                </label>
              </>
            )}
            {t === "settings" && (
              <>
                <Field label="Datenschutzkontakt">
                  <input
                    name="privacy_contact"
                    required
                    defaultValue={r?.privacy_contact}
                  />
                </Field>
                <Field label="Prüffrist für Aufbewahrung (Monate)">
                  <input
                    name="retention_months"
                    type="number"
                    min="1"
                    max="120"
                    required
                    defaultValue={r?.retention_months || 24}
                  />
                </Field>
                <Field label="Zusätzliche Datenschutzhinweise">
                  <textarea
                    rows={8}
                    name="privacy_text"
                    required
                    placeholder="Rechtsgrundlage, Dienstleister, Region, Aufbewahrung, Rechte und Aufsichtsbehörde"
                    defaultValue={r?.privacy_text}
                  />
                </Field>
              </>
            )}
          </fieldset>
          {editable && (
            <div className="form-actions">
              <Button type="submit" disabled={busy}>
                {busy
                  ? "Bitte warten …"
                  : t === "invite"
                    ? "Einladungslink erzeugen"
                    : "Speichern"}
              </Button>
              {r?.id && !(t==="event"&&data.training_registrations.some(a=>a.event_id===r.id)) && t !== "part" && t !== "settings" && t !== "invite" && !(t === "person" && r.id === profile.person_id) && (
                <button
                  type="button"
                  className="danger text-btn"
                  disabled={busy}
                  onClick={() =>
                    t === "account"
                      ? confirm(
                          "Konto endgültig löschen? Personen- und Vereinsdaten bleiben erhalten.",
                        ) &&
                        run(async () => {
                          await admin({ action: "delete", id: r.id });
                        })
                      : remove(
                          (
                            {
                              person: "people",
                              group: "groups",
                              assignment: "assignments",
                              job: "workshop",
                              event: "events",
                            } as Record<string, string>
                          )[t],
                          r.id,
                        )
                  }
                >
                  Löschen
                </button>
              )}
            </div>
          )}
          {manager && t === "person" && r && (
            <div className="actions extra-actions">
              {r.kind === "guardian" && (
                <Button
                  secondary
                  onClick={() => setModal({ type: "invite", row: r })}
                >
                  <Mail size={16} /> Konto einladen
                </Button>
              )}
              {r.kind === "child" && (
                <Button
                  secondary
                  onClick={() =>
                    setModal({
                      type: "assignment",
                      row: { id: "", child_id: r.id },
                    })
                  }
                >
                  <Sailboat size={16} /> Boot zuordnen
                </Button>
              )}
            </div>
          )}
        </form>
      )}
      {t === "person" && r?.kind === "child" && <MediaPanel target={{person_id:r.id}} media={data.media.filter(m=>m.person_id===r.id)} manager={manager} refresh={()=>run(async()=>{},false)} title="Kinderfoto"/>}
      {t === "part" && r && (
        <Photos
          boatId={r.boat_id}
          partId={r.id}
          photos={data.photos.filter((p) => p.part_id === r.id)}
          manager={manager}
          run={run}
          setToast={setToast}
        />
      )}
      {t === "job" && r?.id && (
        <Photos
          boatId={r.boat_id}
          workshopId={r.id}
          photos={data.photos.filter((p) => p.workshop_id === r.id || (r.part_id && p.part_id === r.part_id))}
          manager={manager}
          run={run}
          setToast={setToast}
        />
      )}

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
function isTrainerGroup(id: string, trainerId: string, data: Data) {
  let current = id;
  const visited = new Set<string>();
  while (current && !visited.has(current)) {
    visited.add(current);
    if (
      data.trainer_groups.some(
        (t) => t.group_id === current && t.trainer_id === trainerId,
      )
    )
      return true;
    current = data.groups.find((g) => g.id === current)?.parent_id;
  }
  return false;
}
function Photos({
  boatId,
  partId,
  workshopId,
  photos,
  manager,
  run,
  setToast,
}: {
  boatId: string;
  partId?: string;
  workshopId?: string;
  photos: Row[];
  manager: boolean;
  run: EditorProps["run"];
  setToast: (s: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  async function upload(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
        throw new Error(
          "Bitte JPEG, PNG oder WebP wählen. HEIC vorher als JPEG exportieren.",
        );
      if (file.size > 30 * 1024 * 1024)
        throw new Error("Das Foto darf höchstens 30 MB groß sein.");
      await run(async () => {
        const photo = await shrinkPhoto(file);
        const params = new URLSearchParams({ boat_id: boatId });
        if (partId) params.set("part_id", partId);
        if (workshopId) params.set("workshop_id", workshopId);
        const res = await fetch("/api/photos?" + params, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": photo.type },
          body: photo,
        });
        if (!res.ok)
          throw new Error(
            (await res.json().catch(() => ({}))).error ||
              "Foto konnte nicht gespeichert werden.",
          );
      }, false);
    } catch (e) {
      setToast("Fehler: " + (e as Error).message);
    } finally {
      setUploading(false);
    }
  }
  return (
    <section className="photo-section">
      <h3>
        <Camera size={18} /> Geschützte Fotos
      </h3>
      <p className="subtle">
        Nur Material fotografieren. JPEG, PNG oder WebP · wird automatisch
        verkleinert.
      </p>
      <div className="photos">
        {photos.map((p) => (
          <PrivatePhoto key={p.id} photo={p} manager={manager} run={run} />
        ))}
      </div>
      {manager && (
        <div className="photo-actions">
          <label className="btn secondary">
            <Camera size={17} />
            {uploading ? "Wird hochgeladen …" : "Kamera"}
            <input
              type="file"
              disabled={uploading}
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <label className="btn secondary">
            Foto auswählen
            <input
              type="file"
              disabled={uploading}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      )}
    </section>
  );
}
function PrivatePhoto({
  photo,
  manager,
  run,
}: {
  photo: Row;
  manager: boolean;
  run: EditorProps["run"];
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    let blobURL = "";
    fetch("/api/photos/" + photo.id, { credentials: "same-origin" })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.blob();
      })
      .then((blob) => {
        if (!live) return;
        blobURL = URL.createObjectURL(blob);
        setUrl(blobURL);
      })
      .catch(() => live && setError(true));
    return () => {
      live = false;
      if (blobURL) URL.revokeObjectURL(blobURL);
    };
  }, [photo.id]);
  return (
    <div className="private-photo">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt="Dokumentation eines Bootsteils" />
        </a>
      ) : (
        <span>
          {error ? "Foto konnte nicht geladen werden." : "Foto lädt …"}
        </span>
      )}
      {manager && (
        <button
          type="button"
          aria-label="Foto löschen"
          onClick={() => {
            if (confirm("Foto endgültig löschen?"))
              run(async () => {
                await api("/api/photos/" + photo.id, {}, "DELETE");
              }, false);
          }}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
