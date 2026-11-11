import {TEST_SESSION_POLICY as P,TEST_SESSION_POLICY_JSON} from './session-test-policy.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createIndependentWorker,passwordHash} from '../../independent/auth.mjs';
import {authorityModel} from './authority-model.mjs';
const origin='https://map.example.invalid',password='synthetic-entry-only',salt='synthetic-entry-only-salt';
async function fixture(){
 const env={MAP_ORIGIN:origin,MAP_AUTH_GENERATION:'1',MAP_SESSION_POLICY:TEST_SESSION_POLICY_JSON,MAP_OWNER_SALT:salt,MAP_OWNER_PASSWORD_HASH:await passwordHash(password,salt)};
 const model=authorityModel(env);env.MAP_AUTHORITY=model.namespace;let calls=0;
 const worker=createIndependentWorker({fetch:()=>{calls++;return new Response('private synthetic app');}});
 const fetch=(p,init={})=>worker.fetch(new Request(origin+p,init),env,{});
 const login=(value=password,cookie='')=>fetch('/auth/login',{method:'POST',headers:{origin,cookie,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({password:value})});
 return {env,model,fetch,login,get calls(){return calls;}};
}
const pair=r=>r.headers.get('set-cookie').split(';')[0];
const isForm=async r=>(await r.text()).includes('<form action="/auth/login"');
test('live authoritative session reentering login URL redirects to same-origin root without extending cookie/state',async()=>{
 const f=await fixture(),login=await f.login(),cookie=pair(login),before=structuredClone(f.model.store.get('owner'));
 assert.match(login.headers.get('set-cookie'),/Max-Age=2592000/);
 const r=await f.fetch('/auth/login?return_to=https://evil.invalid',{headers:{cookie}});
 assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/');assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(f.calls,0);
 assert.deepEqual(f.model.store.get('owner'),before);assert.equal((await f.fetch('/',{headers:{cookie}})).status,200);
});
test('anonymous, invalid, tampered and duplicate cookie visits keep the original safe login form',async()=>{
 const f=await fixture(),cookie=pair(await f.login());
 for(const value of ['', '__Host-map-session=invalid','__Host-map-session='+'f'.repeat(64),cookie+'; '+cookie]){
  const r=await f.fetch('/auth/login',{headers:{cookie:value}});assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null);assert.match(r.headers.get('content-security-policy'),/form-action 'self'/);assert.equal(await isForm(r),true);
 }
 assert.equal(f.calls,0);
});
test('exact candidate idle expiry shows login form rather than redirecting in a loop',async t=>{
 const now=1900000000000;t.mock.timers.enable({apis:['Date'],now});const f=await fixture(),cookie=pair(await f.login());
 t.mock.timers.setTime(now+P.idleMs-1);assert.equal((await f.fetch('/auth/login',{headers:{cookie}})).status,303);
 t.mock.timers.setTime(now+P.idleMs);const r=await f.fetch('/auth/login',{headers:{cookie}});assert.equal(r.status,200);assert.equal(await isForm(r),true);assert.equal((await f.fetch('/api/status',{headers:{cookie}})).status,401);
});
test('authority unavailable with a shaped session fails closed instead of pretending expiry or issuing a cookie',async()=>{
 const f=await fixture(),cookie=pair(await f.login());f.model.failStorage(true);
 const r=await f.fetch('/auth/login',{headers:{cookie}});assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);assert.equal(await isForm(r),false);assert.equal(f.calls,0);
});
test('login POST keeps password checking/new proposed rolling issuance; missing origin/cross-site/forgery stay rejected',async()=>{
 const f=await fixture(),cookie=pair(await f.login());assert.equal((await f.login('wrong',cookie)).status,401);
 assert.equal((await f.fetch('/',{headers:{cookie}})).status,200);const good=await f.login(password,cookie);assert.equal(good.status,303);assert.match(good.headers.get('set-cookie'),/Max-Age=2592000/);assert.notEqual(pair(good),cookie);
 assert.equal((await f.fetch('/auth/login',{method:'POST',headers:{cookie}})).status,403);
 for(const headers of [{'sec-fetch-site':'cross-site'},{'x-map-owner':'forged'}]){const r=await f.fetch('/auth/login',{headers:{cookie,...headers}});assert([400,403].includes(r.status));assert.equal(r.headers.get('set-cookie'),null);}
 assert.equal((await f.fetch('/auth/login',{method:'HEAD',headers:{cookie}})).status,405);
});
test('legacy sign-in alias reaches root for a live session; explicit logout still revokes and shows form',async()=>{
 const f=await fixture(),cookie=pair(await f.login()),alias=await f.fetch('/signin-with-chatgpt?return_to=https://evil.invalid',{headers:{cookie}});
 assert.equal(alias.headers.get('location'),'/auth/login');const next=await f.fetch(alias.headers.get('location'),{headers:{cookie}});assert.equal(next.status,303);assert.equal(next.headers.get('location'),'/');
 const out=await f.fetch('/auth/logout',{method:'POST',headers:{origin,cookie}});assert.equal(out.status,303);assert.match(out.headers.get('set-cookie'),/Max-Age=0/);assert.match(out.headers.get('clear-site-data'),/storage/);
 const r=await f.fetch('/auth/login',{headers:{cookie}});assert.equal(r.status,200);assert.equal(await isForm(r),true);assert.equal((await f.fetch('/api/status',{headers:{cookie}})).status,401);
});
test('manifest launches same-origin root in standalone mode; this is a source contract, not a device launch observation',async()=>{
 const m=JSON.parse(await readFile(new URL('../../public/manifest.webmanifest',import.meta.url),'utf8'));
 assert.equal(m.id,'/');assert.equal(m.start_url,'/');assert.equal(m.scope,'/');assert.equal(m.display,'standalone');
});
