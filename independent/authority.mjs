import {digest,equal,hex,passwordHash} from './crypto.mjs';
import {MAX_SESSIONS,validSession,newSession,renewSession,readSessionPolicy,samePolicy} from './session-policy.mjs';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function normalizeRecord(r){
 if(!r||![1,2].includes(r.schema)||!Number.isSafeInteger(r.generation)||r.generation<1||!/^[a-f0-9]{64}$/.test(r.fingerprint||'')||
  !Number.isSafeInteger(r.attempts?.count)||r.attempts.count<0||r.attempts.count>5||!Number.isFinite(r.attempts.until)||r.attempts.until<0||
  !Array.isArray(r.sessions)||r.sessions.length>MAX_SESSIONS)return null;
 let sessions=r.sessions;
 if(r.schema===1){
  if(!sessions.every(s=>s&&Object.keys(s).every(k=>['key','expires'].includes(k))&&/^[a-f0-9]{64}$/.test(s.key||'')&&Number.isSafeInteger(s.expires)&&s.expires>0))return null;
  sessions=sessions.map(s=>({kind:'legacy-v1',key:s.key,expires:s.expires}));
 }
 if(!sessions.every(validSession)||new Set(sessions.map(s=>s.key)).size!==sessions.length)return null;
 return {...r,schema:2,sessions};
}
// Same named SQLite authority; schema2 makes rollback to schema1 fail closed.
export class OwnerAuthority{
 constructor(state,env){this.state=state;this.env=env;}
 now(){return Date.now();}
 async fetch(request){try{return await this.state.blockConcurrencyWhile(async()=>{
  const generation=Number(this.env.MAP_AUTH_GENERATION);
  if(!Number.isSafeInteger(generation)||generation<1||!/^[a-f0-9]{64}$/.test(this.env.MAP_OWNER_PASSWORD_HASH||'')||(this.env.MAP_OWNER_SALT||'').length<16)return reply({error:'Auth configuration unavailable'},503);
  if(request.method!=='POST'||new URL(request.url).origin!=='https://map-auth.internal')return reply({error:'Invalid authority request'},400);
  const body=await request.json();if(body.generation!==generation)return reply({error:'Auth generation mismatch'},503);
  const action=new URL(request.url).pathname;
  if(!['/login','/verify','/refresh','/logout','/revoke-others'].includes(action))return reply({error:'Unknown authority operation'},404);
  const policy=readSessionPolicy(this.env);
  if(!policy&&['/login','/refresh','/revoke-others'].includes(action))return reply({error:'Explicit session policy required'},503);
  const fingerprint=await digest(this.env.MAP_OWNER_SALT+':'+this.env.MAP_OWNER_PASSWORD_HASH),stored=await this.state.storage.get('owner');
  let record=stored?normalizeRecord(stored):null;
  if(stored&&!record)return reply({error:'Auth state unavailable'},503);
  if(record&&(generation<record.generation||(generation===record.generation&&fingerprint!==record.fingerprint)))return reply({error:'Auth generation conflict'},503);
  if(!record||generation>record.generation){if(!policy)return reply({error:'Explicit session policy required'},503);record={schema:2,generation,fingerprint,attempts:{count:0,until:0},sessions:[]};await this.state.storage.put('owner',record);}
  const now=this.now();if(!Number.isSafeInteger(now)||now<=0)return reply({error:'Auth clock unavailable'},503);
  record.sessions=record.sessions.filter(s=>s.expires>now&&(s.kind==='legacy-v1'||s.renewedAt<=now));
  const key=typeof body.token==='string'&&/^[a-f0-9]{64}$/.test(body.token)?await digest(body.token):null;
  const session=record.sessions.find(s=>s.key===key);
  if(action==='/revoke-others'&&!session)return reply({error:'Owner session required'},401);
  if(action==='/login'||action==='/revoke-others'){
   if(record.attempts.until>now&&record.attempts.count>=5)return reply({error:'Try again later'},429);
   record.attempts={count:(record.attempts.until>now?record.attempts.count:0)+1,until:record.attempts.until>now?record.attempts.until:now+300000};
   await this.state.storage.put('owner',record);
   const password=body.password;
   if(typeof password!=='string'||!password||password.length>256||!equal(await passwordHash(password,this.env.MAP_OWNER_SALT),this.env.MAP_OWNER_PASSWORD_HASH))return reply({error:'Login failed'},401);
   record.attempts={count:0,until:0};
   if(action==='/revoke-others'){record.sessions=[session];await this.state.storage.put('owner',record);return reply({revoked:true});}
   const token=hex(crypto.getRandomValues(new Uint8Array(32))),fresh=newSession(await digest(token),now,policy);
   record.sessions=[...record.sessions.slice(-(MAX_SESSIONS-1)),fresh];
   await this.state.storage.put('owner',record);return reply({token,expiresAt:fresh.expires,serverNow:now,cookieLimitMs:policy.idleMs});
  }
  if(action==='/logout'){record.sessions=record.sessions.filter(s=>s.key!==key);const persisted=!policy&&stored?.schema===1?{...record,schema:1,sessions:record.sessions.map(({key,expires})=>({key,expires}))}:record;await this.state.storage.put('owner',persisted);return reply({revoked:true});}
  if(!session)return action==='/refresh'?reply({error:'Owner session required'},401):reply({authenticated:false});
  // GET verification never extends a deadline or persists a schema1 migration.
  if(action==='/verify')return reply({authenticated:true});
  const renewed=renewSession(session,now,policy);if(renewed)await this.state.storage.put('owner',record);
  const renewable=session.kind==='rolling-v2'&&samePolicy(session.policy,policy)&&session.expires<session.absoluteExpires;
  return reply({authenticated:true,renewed,renewable,refreshAfterMs:renewable?Math.max(1,session.renewedAt+policy.renewEveryMs-now):null,legacy:session.kind==='legacy-v1',policyChanged:session.kind==='rolling-v2'&&!samePolicy(session.policy,policy),expiresAt:session.expires,serverNow:now,cookieLimitMs:session.policy?.idleMs});
 });}catch{return reply({error:'Auth authority unavailable'},503);}}
}
