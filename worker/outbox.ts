import {Policy,berlinToday} from './policy.ts';
import {emailAddress,mailConfig} from './mail.ts';
import type {Env} from './types.ts';
export async function sendClubMail(env:Env,email:string,subject:string,text:string,idempotencyKey?:string){
 const config=mailConfig(env);if(!config)throw new Error('MAIL_NOT_CONFIGURED');
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json',...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},body:JSON.stringify({from:config.from,to:[email],subject,text}),signal:AbortSignal.timeout(15000)});
 const result=await res.json().catch(()=>({})) as {id?:string;name?:string};
 if(!res.ok){
  const suffix=res.status===409&&result.name==='concurrent_idempotent_requests'?'_RETRY':'';
  throw new Error('MAIL_PROVIDER_'+res.status+suffix);
 }
 return String(result.id||'').slice(0,200);
}
const seconds=()=>Math.floor(Date.now()/1000);
export async function drainOutbox(env:Env,limit=5){
 if(!mailConfig(env))return {processed:0,configured:false};
 const now=seconds();
 const policyTables=['groups','people','guardians','trainer_groups'];
 const policyRows=await env.DB.batch(policyTables.map(t=>env.DB.prepare('SELECT * FROM '+t)));
 const policyData=Object.fromEntries(policyTables.map((t,i)=>[t,policyRows[i].results]));
 const rows=(await env.DB.prepare("SELECT o.*,n.user_id,n.title,n.body,n.event_id,n.event_revision,e.revision AS current_revision,e.group_id,u.email,p.active,p.role,p.person_id FROM mail_outbox o JOIN notifications n ON n.id=o.notification_id JOIN users u ON u.id=n.user_id JOIN profiles p ON p.id=u.id LEFT JOIN events e ON e.id=n.event_id WHERE (o.state='pending' AND o.next_attempt_at<=?1) OR (o.state='sending' AND o.lease_until<=?1) ORDER BY o.next_attempt_at,o.id LIMIT ?2").bind(now,Math.max(1,Math.min(limit,10))).all()).results;
 let processed=0;
 for(const row of rows){
  const claim=crypto.randomUUID();
  const claimed=await env.DB.prepare("UPDATE mail_outbox SET state='sending',claim=?1,lease_until=?2,attempts=attempts+1,first_attempt_at=COALESCE(first_attempt_at,?3) WHERE id=?4 AND ((state='pending' AND next_attempt_at<=?3) OR (state='sending' AND lease_until<=?3))").bind(claim,now+90,now,row.id).run();
  if(!claimed.meta?.changes)continue;
  const recipient=emailAddress(row.email);
  const allowed=new Policy({uid:row.user_id,role:row.active?row.role:null,person:row.person_id,today:berlinToday()},policyData).canGroup(row.group_id);
  if(!row.active||!allowed||!recipient||!row.event_id||row.current_revision!==row.event_revision){
   await env.DB.prepare("UPDATE mail_outbox SET state='skipped',last_error='NOTICE_NO_LONGER_CURRENT',claim=NULL,lease_until=0 WHERE id=?1 AND claim=?2").bind(row.id,claim).run();continue;
  }
  // Resend bewahrt Idempotenzschlüssel 24 h. Unklare ältere Sendungen werden
  // nicht automatisch erneut verschickt, um nach Ablauf keine Duplikate auszulösen.
  if(row.first_attempt_at&&now-row.first_attempt_at>=23*3600){
   await env.DB.prepare("UPDATE mail_outbox SET state='failed',last_error='MAIL_REVIEW_REQUIRED',claim=NULL,lease_until=0 WHERE id=?1 AND claim=?2").bind(row.id,claim).run();continue;
  }
  try{
   const origin=mailConfig(env)!.origin;
   const provider=await sendClubMail(env,recipient,'RMDSC Jugend · '+row.title,row.body+'\n\nDen aktuellen Stand findest du in deiner Vereins-App:\n'+origin+'\n\nDein RMDSC-Jugendteam','rmdsc-notice/'+row.id);
   await env.DB.prepare("UPDATE mail_outbox SET state='sent',sent_at=?1,provider_id=?2,last_error=NULL,claim=NULL,lease_until=0 WHERE id=?3 AND claim=?4").bind(new Date().toISOString(),provider,row.id,claim).run();
  }catch(error){
   const code=/^MAIL_PROVIDER_\d+(_RETRY)?$/.test((error as Error).message)?(error as Error).message:'MAIL_NETWORK_ERROR';
   const retry=code==='MAIL_NETWORK_ERROR'||/^MAIL_PROVIDER_(429|5\d\d|409_RETRY)$/.test(code),attempt=Number(row.attempts)+1;
   await env.DB.prepare("UPDATE mail_outbox SET state=?1,next_attempt_at=?2,last_error=?3,claim=NULL,lease_until=0 WHERE id=?4 AND claim=?5").bind(retry&&attempt<6?'pending':'failed',seconds()+Math.min(21600,60*2**(attempt-1)),code,row.id,claim).run();
  }
  processed++;
 }
 return {processed,configured:true};
}
export async function operationsStatus(env:Env){
 const config=mailConfig(env),missing=[];
 if(!env.RESEND_API_KEY?.trim())missing.push('RESEND_API_KEY');
 if(!env.MAIL_FROM)missing.push('MAIL_FROM');
 if(!env.APP_ORIGIN)missing.push('APP_ORIGIN');
 const mail=(await env.DB.prepare('SELECT state,count(*) AS count FROM mail_outbox GROUP BY state').all()).results;
 return {mail:{configured:!!config,from:config?.from||null,origin:config?.origin||null,missing,configuration_valid:!!config,queue:Object.fromEntries(mail.map(r=>[r.state,r.count]))},backup:{mode:'Cloudflare D1 Time Travel',includes_photos:true,guide:'Sicherung und Wiederherstellung im Betreiberhandbuch'},chat:{endpoint:(env.APP_ORIGIN||'').replace(/\/$/,'')+'/mcp',personal_login_required:true}};
}
