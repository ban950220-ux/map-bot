import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {createIndependentWorker} from '../../independent/auth.mjs';
import {loginPwaScript,loginPwaCsp} from '../../independent/login-pwa.mjs';

test('anonymous installer uses only a matching hashed public script without granting a session',async()=>{
  const worker=createIndependentWorker({fetch(){throw Error('must not delegate');}});
  const r=await worker.fetch(new Request('https://map.test/auth/login'),{MAP_ORIGIN:'https://map.test',MAP_AUTH_GENERATION:'1',MAP_AUTHORITY:{}},{});
  const html=await r.text();
  assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('cache-control'),'no-store');
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length,1);assert.equal(scripts[0][1],loginPwaScript);
  assert.equal(r.headers.get('content-security-policy'),loginPwaCsp);
  assert(loginPwaCsp.includes("script-src 'sha256-"+createHash('sha256').update(loginPwaScript).digest('base64')+"'"));
  assert(loginPwaCsp.includes("worker-src 'self'"));assert(!loginPwaCsp.includes("script-src 'unsafe-inline'"));
});
test('login installer registers same-origin without accessing inputs and reports refusal',async()=>{
  for(const rejected of [false,true]){
    const calls=[],status={textContent:''};
    const document={getElementById(id){assert.equal(id,'pwa-status');return status;}};
    const navigator={serviceWorker:{register:async(url,options)=>{calls.push([url,options.scope,options.updateViaCache]);if(rejected)throw Error('fixture refusal');}}};
    await runInNewContext(loginPwaScript,{window:{isSecureContext:true},navigator,document});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(calls,[['/sw.js','/','none']]);assert.match(status.textContent,rejected?/실패/:/등록 완료/);
  }
  runInNewContext(loginPwaScript,{window:{isSecureContext:true},navigator:{}});
  runInNewContext(loginPwaScript,{window:{isSecureContext:false},navigator:{serviceWorker:{register(){throw Error('must not register');}}}});
});
const swSource=await readFile(new URL('../../independent/sw.js',import.meta.url),'utf8');
function worker(fetch){
  const listeners={};let claimed=0,skipped=0;
  runInNewContext(swSource,{self:{location:{origin:'https://map.test'},addEventListener:(n,f)=>listeners[n]=f,skipWaiting:()=>{skipped++;},clients:{claim:()=>{claimed++;}}},fetch,URL,Response});
  return {listeners,counts:()=>({claimed,skipped})};
}
test('worker activation still claims clients and skips waiting without cache or unregister',()=>{
  const w=worker(()=>{throw Error('unused');});w.listeners.install();w.listeners.activate({waitUntil(){}});
  assert.deepEqual(w.counts(),{claimed:1,skipped:1});assert.doesNotMatch(swSource,/caches\.|localStorage|indexedDB|unregister\s*\(/);
});
for(const code of [200,401,403,503])test('worker leaves online response '+code+' to browser default navigation',()=>{
  const expected=new Response('fixture response',{status:code});let intercepted=false,called=0;
  const w=worker(()=>{called++;return expected;});
  w.listeners.fetch?.({request:{method:'GET',mode:'navigate',destination:'document',url:'https://map.test/auth/login'},respondWith(){intercepted=true;}});
  assert.equal(w.listeners.fetch,undefined);assert.equal(intercepted,false);assert.equal(called,0);
  // The UA, not this service worker, now receives network responses/errors.
});
test('custom offline503 is deliberately absent; worker neither caches private data nor synthesises offline HTML',()=>{
  const w=worker(()=>{throw Error('must not issue its own network request');});
  assert.equal(w.listeners.fetch,undefined);assert.doesNotMatch(swSource,/respondWith|new Response|<html|caches\./);
});
for(const [method,mode,url] of [['POST','navigate','https://map.test/auth/login'],['GET','cors','https://map.test/api/status'],['GET','navigate','https://other.test/']])
test('worker does not intercept '+method+' '+mode+' '+new URL(url).pathname,()=>{
  let intercepted=false;const w=worker(()=>{throw Error('must not fetch');});
  w.listeners.fetch?.({request:{method,mode,url},respondWith(){intercepted=true;}});assert.equal(intercepted,false);
});
