import {useEffect, useRef, useState, type FormEvent} from "react";
import {admin,date} from "./lib";

type Signup = {
  id:string; user_id:string|null; name:string|null; email:string|null;
  active:boolean; created_at:string;
};
type ClubLink = {
  id:string; label:string; created_at:string; disabled_at:string|null; signups:Signup[];
};

export function GroupInvites() {
  const [links,setLinks]=useState<ClubLink[]>([]);
  const [label,setLabel]=useState("");
  const [created,setCreated]=useState<{id:string;url:string}|null>(null);
  const [notice,setNotice]=useState("");
  const [loading,setLoading]=useState(true);
  const [working,setWorking]=useState(false);
  const actionLock=useRef(false);
  const linkField=useRef<HTMLInputElement>(null);

  async function refresh() {
    setLinks((await admin({action:"group_invite_list"})).links);
  }
  useEffect(()=>{
    let active=true;
    admin({action:"group_invite_list"}).then(r=>{if(active)setLinks(r.links)})
      .catch(e=>{if(active)setNotice(e.message)})
      .finally(()=>{if(active)setLoading(false)});
    return ()=>{active=false};
  },[]);

  async function act(work:()=>Promise<void>) {
    if(actionLock.current)return;
    actionLock.current=true;
    setWorking(true);
    setNotice("");
    try {await work()} catch(e){setNotice((e as Error).message)}
    finally {actionLock.current=false;setWorking(false)}
  }
  function create(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void act(async()=>{
      const result=await admin({action:"group_invite_create",label});
      setCreated({id:result.id,url:result.link});
      setLabel("");
      await refresh();
    });
  }
  async function copy() {
    if(!created)return;
    try {
      await navigator.clipboard.writeText(created.url);
      setNotice("Link kopiert. Du kannst ihn jetzt in WhatsApp einfügen.");
    } catch {
      linkField.current?.select();
      setNotice("Der Link ist markiert. Du kannst ihn manuell kopieren.");
    }
  }

  return <section className="panel" aria-labelledby="group-invites-heading">
    <h2 id="group-invites-heading">Vereinslinks für mehrere Anmeldungen</h2>
    <p>Teile einen Link in eurer WhatsApp-Gruppe. Wer ihn öffnet, kann ein eigenes Konto anlegen. Der Link bleibt aktiv, bis du ihn deaktivierst.</p>
    <form className="actions group-invite-create" onSubmit={create}>
      <div className="field">
        <label htmlFor="club-invite-label">Interner Name, z. B. WhatsApp Jugend</label>
        <input id="club-invite-label" value={label} onChange={e=>setLabel(e.target.value)} required maxLength={100}/>
      </div>
      <button type="submit" className="btn" disabled={working||!label.trim()}>Vereinslink erstellen</button>
    </form>
    {created && <div className="notice">
      <div className="field">
        <label htmlFor="new-club-invite">Neuer Vereinslink</label>
        <input ref={linkField} id="new-club-invite" readOnly value={created.url} onFocus={e=>e.target.select()}/>
      </div>
      <div className="actions"><button type="button" className="btn secondary" onClick={()=>void copy()}>Link kopieren</button></div>
      <p className="subtle">Kopiere den Link jetzt. Aus Sicherheitsgründen wird die Adresse danach nicht erneut angezeigt; die Nutzungsliste bleibt erhalten.</p>
    </div>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {loading && <p role="status">Vereinslinks werden geladen …</p>}
    {!loading && !links.length && <p className="subtle">Noch keine Vereinslinks angelegt.</p>}
    <div className="group-invite-list">
      {links.map(link=><details key={link.id} className="group-invite-item">
        <summary><strong>{link.label}</strong> · {link.signups.length} {link.signups.length===1?"Anmeldung":"Anmeldungen"} · {link.disabled_at?"Deaktiviert":"Aktiv"}</summary>
        <p className="subtle">Erstellt am {date(link.created_at)}{link.disabled_at?" · deaktiviert am "+date(link.disabled_at):""}</p>
        {!link.disabled_at && <button type="button" className="btn secondary" disabled={working} onClick={()=>{
          if(!confirm("Vereinslink deaktivieren? Bereits angelegte Konten bleiben aktiv."))return;
          void act(async()=>{
            await admin({action:"group_invite_disable",id:link.id});
            setCreated(c=>c?.id===link.id?null:c);
            await refresh();
            setNotice("Der Vereinslink ist deaktiviert. Bestehende Konten bleiben unverändert.");
          });
        }}>Link deaktivieren</button>}
        {link.signups.length===0 && <p className="subtle">Noch keine Anmeldung über diesen Link.</p>}
        {link.signups.map(signup=><div key={signup.id} className="account">
          <div>
            <strong>{signup.name||signup.email||"Konto gelöscht"}</strong>
            <small>{signup.name&&signup.email?signup.email+" · ":""}{date(signup.created_at)}{signup.user_id?" · E-Mail beim Beitritt nicht verifiziert":""}</small>
          </div>
          {signup.user_id&&<span className="badge">{signup.active?"Aktiv":"Gesperrt"}</span>}
          {signup.user_id&&signup.active&&<button type="button" className="btn secondary" disabled={working} onClick={()=>{
            if(!confirm("Dieses Konto sperren und die aktiven Sitzungen beenden? Andere Konten und der Link bleiben unverändert."))return;
            void act(async()=>{
              await admin({action:"group_invite_suspend",id:signup.id});
              await refresh();
              setNotice("Konto gesperrt.");
            });
          }}>Konto sperren</button>}
        </div>)}
      </details>)}
    </div>
  </section>;
}
