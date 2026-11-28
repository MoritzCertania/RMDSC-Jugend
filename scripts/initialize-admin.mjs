// Only for an empty installation. Credentials are read from the process environment.
const {APP_ORIGIN,INITIAL_ADMIN_SECRET}=process.env;
if(!APP_ORIGIN||!INITIAL_ADMIN_SECRET)throw new Error('APP_ORIGIN und INITIAL_ADMIN_SECRET müssen in der Prozessumgebung gesetzt sein.');
const origin=new URL(APP_ORIGIN).origin;
if(!origin.startsWith('https://'))throw new Error('HTTPS erforderlich.');
const res=await fetch(origin+'/api/admin/initialize',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({secret:INITIAL_ADMIN_SECRET})});
const result=await res.json();
if(!res.ok)throw new Error(result.error||'Einrichtung fehlgeschlagen.');
console.log(result.message);
