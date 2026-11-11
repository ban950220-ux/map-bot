import {TEST_SESSION_POLICY as P,TEST_SESSION_POLICY_JSON} from './session-test-policy.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createIndependentWorker,passwordHash} from '../../independent/auth.mjs';
import {newSession,renewSession,validSession,cookieSeconds,readSessionPolicy} from '../../independent/session-policy.mjs';
import {startSessionActivity} from '../../independent/session-activity.mjs';
import {authorityModel} from './authority-model.mjs';
import {OwnerAuthority as Schema1Authority} from './fixtures/schema1-authority.mjs';
const origin='https://map.example.invalid',password='synthetic-session-integration',salt='synthetic-session-integration-salt';
const pair=r=>r.headers.get('set-cookie')?.split(';')[0],base=1900000000000;
test('approved policy is exactly30day idle90day absolute and1day renewal',()=>{
 assert.deepEqual(P,{id:'map-owner-30d-90d-v1',idleMs:2592000000,absoluteMs:7776000000,renewEveryMs:86400000});
});
test('absolute cap stops mounted-client refresh requests after terminal response',async()=>{
 const target=new EventTarget(),document=new EventTarget();document.visibilityState='visible';let now=0,calls=0,run;
 const stop=startSessionActivity({target,document,now:()=>now,setTimer:fn=>{run=fn;return 1;},clearTimer:()=>{},request:async()=>{calls++;return {status:200,ok:true,renewable:calls===1,refreshAfterMs:calls===1?86400000:null};}});
 await new Promise(setImmediate);assert.equal(calls,1);
 for(let n=1;n<288;n++){now=n*300000;target.dispatchEvent(new Event('pointerdown'));run();}
 assert.equal(calls,1);now=86400000;target.dispatchEvent(new Event('keydown'));await new Promise(setImmediate);assert.equal(calls,2);
 for(let n=1;n<=31*288;n++){now=86400000+n*300000;target.dispatchEvent(new Event('pointerdown'));run();}
 assert.equal(calls,2);stop();
});
test('server extends at most60daily times then returns a terminal cap hint without further writes',async t=>{
 const f=await fixture(t),c=pair(await f.login());let writes=0,cookies=0;const put=f.model.state.storage.put;f.model.state.storage.put=async(...args)=>{writes++;return put(...args);};
 for(let day=1;day<90;day++){f.set(base+day*86400000);const r=await f.post('/auth/session/refresh',c);assert.equal(r.status,200);if(r.headers.has('set-cookie'))cookies++;const hint=await r.json();assert.equal(hint.renewable,day<60);if(day>=60)assert.equal(hint.refreshAfterMs,null);}
 assert.equal(writes,60);assert.equal(cookies,60);f.set(base+90*86400000);assert.equal((await f.post('/auth/session/refresh',c)).status,401);
});
test('no implicit operating policy: absent or invalid configuration blocks issuance without initialization',async t=>{
 const f=await fixture(t);
 for(const value of [undefined,'','{}','null',JSON.stringify({...P,absoluteMs:0}),JSON.stringify({...P,renewEveryMs:P.idleMs})]){
  if(value===undefined)delete f.env.MAP_SESSION_POLICY;else f.env.MAP_SESSION_POLICY=value;
  assert.equal(readSessionPolicy(f.env),null);const r=await f.login();assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);assert.equal(f.model.store.size,0);
 }
});
test('removing explicit policy keeps stored sessions verifiable/revocable without extending them',async t=>{
 const f=await fixture(t),c=pair(await f.login()),before=structuredClone(f.model.store.get('owner'));delete f.env.MAP_SESSION_POLICY;f.set(base+P.renewEveryMs);
 assert.equal((await f.get(c)).status,200);const r=await f.post('/auth/session/refresh',c);assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);assert.deepEqual(f.model.store.get('owner'),before);
 assert.equal((await f.post('/auth/logout',c)).status,303);assert.equal((await f.get(c)).status,401);
});
test('schema1 under missing policy keeps original read/logout without migration',async t=>{
 const f=await fixture(t);delete f.env.MAP_SESSION_POLICY;const old=new Schema1Authority(f.model.state,f.env),r=await old.fetch(new Request('https://map-auth.internal/login',{method:'POST',body:JSON.stringify({generation:1,password})})),c='__Host-map-session='+(await r.json()).token;
 assert.equal((await f.get(c)).status,200);assert.equal(f.model.store.get('owner').schema,1);assert.equal((await f.post('/auth/logout',c)).status,303);assert.equal(f.model.store.get('owner').schema,1);assert.equal((await f.get(c)).status,401);
});
test('shorter or longer configured policy never changes or silently renews an existing snapshot',async t=>{
 const f=await fixture(t),c=pair(await f.login()),before=structuredClone(f.model.store.get('owner'));f.set(base+P.renewEveryMs);
 for(const next of [{id:'synthetic-short-v1',idleMs:86400000,absoluteMs:30*86400000,renewEveryMs:3600000},{...P,id:'synthetic-long-v1',idleMs:60*86400000,absoluteMs:730*86400000}]){
  f.env.MAP_SESSION_POLICY=JSON.stringify(next);f.model.restart();assert.equal((await f.get(c)).status,200);const r=await f.post('/auth/session/refresh',c);assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null);assert.deepEqual(f.model.store.get('owner'),before);
 }
 f.set(base+P.idleMs);assert.equal((await f.get(c)).status,401);
});
test('new sign-in adopts explicit new policy while existing sessions retain independent deadlines',async t=>{
 const f=await fixture(t),a=pair(await f.login()),next={id:'synthetic-short-v2',idleMs:86400000,absoluteMs:30*86400000,renewEveryMs:3600000};f.env.MAP_SESSION_POLICY=JSON.stringify(next);
 const r=await f.login();assert.equal(r.status,303);assert(/Max-Age=86400;/.test(r.headers.get('set-cookie')));const b=pair(r);f.set(base+86400000);assert.equal((await f.get(a)).status,200);assert.equal((await f.get(b)).status,401);
});
async function fixture(t){
 t.mock.timers.enable({apis:['Date'],now:base});
 const env={MAP_ORIGIN:origin,MAP_AUTH_GENERATION:'1',MAP_SESSION_POLICY:TEST_SESSION_POLICY_JSON,MAP_OWNER_SALT:salt,MAP_OWNER_PASSWORD_HASH:await passwordHash(password,salt)};
 const model=authorityModel(env);env.MAP_AUTHORITY=model.namespace;
 const worker=createIndependentWorker({fetch:()=>new Response('synthetic private app')});
 const fetch=(p,init={})=>worker.fetch(new Request(origin+p,init),env,{});
 const post=(p,cookie='',value)=>fetch(p,{method:'POST',headers:{origin,cookie,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(value===undefined?{}:{password:value})});
 const login=()=>post('/auth/login','',password);
 const get=cookie=>fetch('/api/status',{headers:{cookie}});
 return {env,model,fetch,post,login,get,set:n=>t.mock.timers.setTime(n)};
}
test('finite policy has exact idle/absolute bounds and cookie seconds round down',()=>{
 const s=newSession('a'.repeat(64),base,P);assert(validSession(s));assert.equal(s.expires,base+P.idleMs);
 assert.equal(cookieSeconds(s.expires,base,P.idleMs),2592000);assert.equal(cookieSeconds(base+999,base,P.idleMs),null);
 assert.equal(cookieSeconds(base+1000,base,P.idleMs),1);assert.equal(cookieSeconds(base,base,P.idleMs),null);
 assert.equal(renewSession(s,base+P.renewEveryMs-1,P),false);assert.equal(renewSession(s,base+P.renewEveryMs,P),true);
 assert.equal(renewSession({...s,kind:'legacy-v1'},base+P.renewEveryMs*2,P),false);
 for(let n=2;n<=P.absoluteMs/86400000;n++)renewSession(s,base+n*86400000,P);
 assert.equal(s.expires,base+P.absoluteMs);assert.equal(renewSession(s,base+P.absoluteMs,P),false);
});
test('login cookie is host-only Strict/HttpOnly/Secure persistent and matches committed deadline',async t=>{
 const f=await fixture(t),r=await f.login(),h=r.headers.get('set-cookie');assert.equal(r.status,303);
 assert(/Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000; Expires=/.test(h));assert(!/Domain=/i.test(h));
 const record=f.model.store.get('owner');assert.equal(record.schema,2);assert.equal(record.sessions[0].expires,base+P.idleMs);
 assert.equal(Date.parse(h.split('Expires=')[1]),record.sessions[0].expires);assert(!JSON.stringify(record).includes(pair(r).split('=')[1]));
});
test('passive GET and login URL do not renew cookie, state or schema',async t=>{
 const f=await fixture(t),c=pair(await f.login()),before=structuredClone(f.model.store.get('owner'));f.set(base+P.renewEveryMs);
 assert.equal((await f.get(c)).headers.get('set-cookie'),null);const r=await f.fetch('/auth/login',{headers:{cookie:c}});assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/');assert.equal(r.headers.get('set-cookie'),null);assert.deepEqual(f.model.store.get('owner'),before);
});
test('same-origin POST alone renews after interval and concurrent requests commit exactly once',async t=>{
 const f=await fixture(t),c=pair(await f.login());let puts=0;const put=f.model.state.storage.put;f.model.state.storage.put=async(...a)=>{puts++;return put(...a);};
 assert.equal((await f.post('/auth/session/refresh',c)).headers.get('set-cookie'),null);f.set(base+P.renewEveryMs);
 const all=await Promise.all(Array.from({length:12},()=>f.post('/auth/session/refresh',c)));
 assert(all.every(r=>r.status===200));assert.equal(all.filter(r=>r.headers.has('set-cookie')).length,1);assert.equal(puts,1);
 assert.equal(f.model.store.get('owner').sessions[0].expires,base+P.renewEveryMs+P.idleMs);
});
test('refresh GET, cross-site, iframe/foreign Origin, invalid and duplicate cookies cannot refresh',async t=>{
 const f=await fixture(t),c=pair(await f.login()),p='/auth/session/refresh',before=structuredClone(f.model.store.get('owner'));f.set(base+P.renewEveryMs);
 for(const init of [{headers:{cookie:c}},{method:'POST',headers:{cookie:c}},{method:'POST',headers:{cookie:c,origin:'https://foreign.invalid'}},{method:'POST',headers:{cookie:c,origin,'sec-fetch-site':'cross-site','sec-fetch-dest':'iframe'}},{method:'POST',headers:{cookie:c,origin,'x-map-owner':'forged'}},{method:'POST',headers:{cookie:c+'; '+c,origin}}]){
  const r=await f.fetch(p,init);assert([400,401,403,405].includes(r.status));assert.equal(r.headers.get('set-cookie'),null);
 }
 assert.deepEqual(f.model.store.get('owner'),before);
});
test('idle expiry, absolute expiry, exact boundaries and backward clock fail closed',async t=>{
 const f=await fixture(t),c=pair(await f.login());f.set(base+P.idleMs-1);assert.equal((await f.get(c)).status,200);
 f.set(base+P.idleMs);assert.equal((await f.get(c)).status,401);assert.equal((await f.post('/auth/session/refresh',c)).status,401);
 f.set(base);const d=pair(await f.login());for(let n=1;n<P.absoluteMs/86400000;n++){f.set(base+n*86400000);assert.equal((await f.post('/auth/session/refresh',d)).status,200);}
 f.set(base+P.absoluteMs-1);assert.equal((await f.get(d)).status,200);f.set(base+P.absoluteMs);assert.equal((await f.get(d)).status,401);
 f.set(base-1);assert.equal((await f.get(c)).status,401);
});
test('failed refresh commit and failed logout never issue/delete cookie or claim success',async t=>{
 const f=await fixture(t),c=pair(await f.login()),before=structuredClone(f.model.store.get('owner'));f.set(base+P.renewEveryMs);
 const put=f.model.state.storage.put;f.model.state.storage.put=async()=>{throw Error('synthetic put failure');};
 for(const p of ['/auth/session/refresh','/auth/logout']){const r=await f.post(p,c);assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('clear-site-data'),null);}
 assert.deepEqual(f.model.store.get('owner'),before);f.model.state.storage.put=put;assert.equal((await f.get(c)).status,200);
});
test('serialized renewal/logout, delayed cookie replay and restart never revive revoked token',async t=>{
 const f=await fixture(t),c=pair(await f.login());f.set(base+P.renewEveryMs);
 const [renew,out]=await Promise.all([f.post('/auth/session/refresh',c),f.post('/auth/logout',c)]);assert.equal(renew.status,200);assert.equal(out.status,303);assert(/Max-Age=0/.test(out.headers.get('set-cookie')));
 const delayed=pair(renew);assert(delayed);assert.equal((await f.get(delayed)).status,401);f.model.restart();assert.equal((await f.get(c)).status,401);
 const d=pair(await f.login());const [outFirst,refreshAfter]=await Promise.all([f.post('/auth/logout',d),f.post('/auth/session/refresh',d)]);assert.equal(outFirst.status,303);assert.equal(refreshAfter.status,401);assert.equal(refreshAfter.headers.get('set-cookie'),null);
});
test('schema1 original deadline survives reads and refresh; mutation copies without promotion',async t=>{
 const f=await fixture(t),old=new Schema1Authority(f.model.state,f.env);
 const r=await old.fetch(new Request('https://map-auth.internal/login',{method:'POST',body:JSON.stringify({generation:1,password})}));const token=(await r.json()).token,c='__Host-map-session='+token,legacy=structuredClone(f.model.store.get('owner'));
 assert.equal(legacy.schema,1);assert.equal(legacy.sessions[0].expires,base+3600000);
 assert.equal((await f.get(c)).status,200);const refresh=await f.post('/auth/session/refresh',c);assert.equal(refresh.status,200);assert.equal(refresh.headers.get('set-cookie'),null);assert.equal((await refresh.json()).legacy,true);assert.deepEqual(f.model.store.get('owner'),legacy);
 await f.login();const migrated=f.model.store.get('owner');assert.equal(migrated.schema,2);assert.equal(migrated.sessions[0].kind,'legacy-v1');assert.equal(migrated.sessions[0].expires,base+3600000);
 f.set(base+3600000);assert.equal((await f.get(c)).status,401);
});
test('old binary rejects schema2 after logout and cannot reactivate revoked token on rollback',async t=>{
 const f=await fixture(t),c=pair(await f.login());await f.post('/auth/logout',c);
 const old=new Schema1Authority(f.model.state,f.env),r=await old.fetch(new Request('https://map-auth.internal/verify',{method:'POST',body:JSON.stringify({generation:1,token:c.split('=')[1]})}));assert.equal(r.status,503);
 f.model.restart();assert.equal((await f.get(c)).status,401);assert.equal(f.model.store.get('owner').schema,2);
});
test('revoke-others requires live session and shared password throttle, retaining only current device',async t=>{
 const f=await fixture(t),a=pair(await f.login()),b=pair(await f.login());assert.equal((await f.post('/auth/sessions/revoke-others',a,'wrong')).status,401);assert.equal((await f.get(b)).status,200);
 assert.equal((await f.post('/auth/sessions/revoke-others',a,password)).status,303);assert.equal((await f.get(a)).status,200);assert.equal((await f.get(b)).status,401);
 for(let n=0;n<5;n++)assert.equal((await f.post('/auth/sessions/revoke-others',a,'wrong')).status,401);assert.equal((await f.login()).status,429);
});
test('max16 combined sessions evict oldest and do not reset global generation/fingerprint guards',async t=>{
 const f=await fixture(t),first=pair(await f.login());for(let n=0;n<16;n++)await f.login();assert.equal(f.model.store.get('owner').sessions.length,16);assert.equal((await f.get(first)).status,401);
 const c=pair(await f.login());f.model.restart({...f.env,MAP_OWNER_SALT:'synthetic-conflicting-salt'});assert.equal((await f.get(c)).status,503);
});
test('activity is foreground-only, rate bounded, single flight, and late completion after logout is ignored',async()=>{
 const target=new EventTarget(),document=new EventTarget();document.visibilityState='hidden';let now=0,calls=0,run,resolve,states=[];
 const stop=startSessionActivity({target,document,now:()=>now,setTimer:fn=>{run=fn;return 1;},clearTimer:()=>{},request:()=>{calls++;return new Promise(r=>resolve=r);},onState:x=>states.push(x)});
 run();assert.equal(calls,0);document.visibilityState='visible';document.dispatchEvent(new Event('visibilitychange'));assert.equal(calls,1);target.dispatchEvent(new Event('pointerdown'));run();assert.equal(calls,1);
 target.dispatchEvent(new Event('map-session-logout'));resolve({status:200,ok:true});await new Promise(setImmediate);assert.deepEqual(states,[]);now=600000;target.dispatchEvent(new Event('keydown'));run();assert.equal(calls,1);stop();
});
test('activity scheduling stops renewing idle/background windows and handles unavailable/expired results',async()=>{
 const target=new EventTarget(),document=new EventTarget();document.visibilityState='visible';let now=0,calls=0,run;const states=[];
 const stop=startSessionActivity({target,document,now:()=>now,setTimer:fn=>{run=fn;return 1;},clearTimer:()=>{},request:async()=>{calls++;return {status:calls===1?503:401,ok:false};},onState:x=>states.push(x)});
 await new Promise(setImmediate);assert.deepEqual(states,['unavailable']);now=600001;run();assert.equal(calls,1);
 document.visibilityState='hidden';target.dispatchEvent(new Event('keydown'));run();assert.equal(calls,1);document.visibilityState='visible';document.dispatchEvent(new Event('visibilitychange'));await new Promise(setImmediate);assert.deepEqual(states,['unavailable','expired']);now+=600000;target.dispatchEvent(new Event('pointerdown'));run();assert.equal(calls,2);stop();
});
