import {Policy,type Data} from './policy.ts';
import {HttpError,type D1Database,type Row} from './types.ts';
export type TrainingActor={uid:string;role:string|null;profile:Row|null};
export function trainingPolicy(user:TrainingActor,data:Data){
 return new Policy({uid:user.uid,role:user.role as 'admin'|'youth'|'trainer'|'parent',person:user.profile?.person_id||null,today:new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin'}).format(new Date())},data);
}
export function mayPlan(p:Policy,event:Row){
 return p.manager||(p.ctx.role==='trainer'&&event.trainer_id===p.ctx.person&&p.canGroup(event.group_id));
}
export async function changeEventStatus(db:D1Database,user:TrainingActor,data:Data,input:Row){
 const p=trainingPolicy(user,data),event=data.events.find(e=>e.id===input.event_id);
 if(!event||!p.canGroup(event.group_id))throw new HttpError(404,'Termin nicht gefunden.');
 if(!mayPlan(p,event))throw new HttpError(403,'Nur die Leitung oder der zuständige Trainer darf diesen Termin absagen.');
 const status=input.status;
 if(!['scheduled','cancelled'].includes(status))throw new HttpError(400,'Ungültiger Terminstatus.');
 const reason=String(input.reason||'').trim();
 if(reason.length>500||(status==='cancelled'&&!reason))throw new HttpError(400,'Bitte einen Absagegrund mit 1 bis 500 Zeichen angeben.');
 if((event.status||'scheduled')===status)return {ok:true,unchanged:true,revision:event.revision,recipients:0};
 if(input.revision!==undefined&&input.revision!==event.revision)throw new HttpError(409,'Der Termin wurde inzwischen geändert. Bitte neu laden.');
 const revision=event.revision+1,now=new Date().toISOString();
 const heading=(status==='cancelled'?'Abgesagt: ':'Findet wieder statt: ')+event.title;
 const when=new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',dateStyle:'full',timeStyle:'short'}).format(new Date(event.starts_at));
 const message=when+' · '+(event.location||'Ort noch offen')+'\n'+(status==='cancelled'?'Grund: '+reason:'Die Absage wurde zurückgenommen. Der Termin findet wieder wie im Kalender angegeben statt.')+'\nDeine bisherige Trainingsanmeldung bleibt erhalten.';
 const profiles=(await db.prepare("SELECT p.*,u.pw_hash IS NOT NULL AS ready FROM profiles p JOIN users u ON u.id=p.id WHERE p.active=1").all()).results;
 const recipients=profiles.filter(r=>r.ready&&['parent','trainer'].includes(r.role)&&trainingPolicy({uid:r.id,role:r.role,profile:r},data).canGroup(event.group_id));
 const statements=[
  db.prepare('UPDATE events SET status=?1,revision=?2,cancellation_reason=?3,cancelled_at=?4 WHERE id=?5 AND revision=?6').bind(status,revision,status==='cancelled'?reason:'',status==='cancelled'?now:null,event.id,event.revision),
 ];
 for(const recipient of recipients){
  const id='event-'+event.id+'-'+revision+'-'+recipient.id;
  statements.push(db.prepare("INSERT OR IGNORE INTO notifications(id,user_id,event_id,event_revision,kind,title,body,created_at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8 WHERE EXISTS(SELECT 1 FROM events WHERE id=?3 AND revision=?4 AND status=?9)").bind(id,recipient.id,event.id,revision,status==='cancelled'?'event_cancelled':'event_reinstated',heading,message,now,status));
  statements.push(db.prepare("INSERT OR IGNORE INTO mail_outbox(id,notification_id) SELECT ?1,?1 WHERE EXISTS(SELECT 1 FROM notifications WHERE id=?1)").bind(id));
 }
 const result=await db.batch(statements);
 if(!result[0].meta?.changes){
  const current=await db.prepare('SELECT status,revision FROM events WHERE id=?1').bind(event.id).first();
  if(current&&current.status===status)return {ok:true,unchanged:true,revision:current.revision,recipients:0};
  throw new HttpError(409,'Der Termin wurde inzwischen geändert. Bitte neu laden.');
 }
 return {ok:true,revision,recipients:recipients.length,mail_queued:recipients.length,status};
}
export async function recordAttendance(db:D1Database,user:TrainingActor,data:Data,input:Row){
 const p=trainingPolicy(user,data),event=data.events.find(e=>e.id===input.event_id),child=data.people.find(c=>c.id===input.child_id&&c.kind==='child');
 if(!event||!child||!p.canGroup(event.group_id)||!p.canChild(child.id))throw new HttpError(404,'Training oder Kind nicht gefunden.');
 if(!p.manager&&user.role!=='trainer')throw new HttpError(403,'Die Anwesenheit wird vom Trainer oder der Jugendleitung erfasst.');
 if(event.kind!=='training'||!p.ancestors(child.group_id).has(event.group_id))throw new HttpError(400,'Kind und Trainingsgruppe passen nicht zusammen.');
 if(event.status==='cancelled')throw new HttpError(400,'Bei einem abgesagten Training kann keine Anwesenheit erfasst werden.');
 if(new Date(event.starts_at).getTime()>Date.now()+30*60000)throw new HttpError(400,'Die Anwesenheit kann ab 30 Minuten vor Trainingsbeginn erfasst werden.');
 if(!['present','absent','excused','unmarked'].includes(input.status))throw new HttpError(400,'Bitte einen gültigen Anwesenheitsstatus wählen.');
 if(input.status==='unmarked'){
  await db.prepare('DELETE FROM training_attendance WHERE event_id=?1 AND child_id=?2').bind(event.id,child.id).run();
  return {ok:true,status:'unmarked'};
 }
 await db.prepare("INSERT INTO training_attendance(id,event_id,child_id,status,recorded_by) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(event_id,child_id) DO UPDATE SET status=excluded.status,recorded_by=excluded.recorded_by,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(crypto.randomUUID(),event.id,child.id,input.status,user.uid).run();
 return {ok:true,status:input.status};
}
