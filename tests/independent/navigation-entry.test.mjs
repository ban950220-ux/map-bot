import {test} from 'node:test';
import {withProviderReferrer} from '../../independent/provider-enabled.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createIndependentWorker} from '../../independent/auth.mjs';
import {publicEntryHtml,publicEntryCsp,publicEntryScript} from '../../independent/public-entry.mjs';
import {navigationCases,navigationFixture,navigationHeaders,syntheticOrigin,syntheticCookie} from './navigation-cases.mjs';

for(const row of navigationCases)test('navigation input: '+row.id,async()=>{
  const f=navigationFixture(createIndependentWorker),r=await f.fetch(row);
  assert.deepEqual({status:r.status,...f.calls},row.candidate);
  assert.equal(r.headers.get('set-cookie'),null);
  if(row.baseline.status===403 && row.candidate.status===200){
    assert.equal(await r.text(),publicEntryHtml);assert.equal(r.headers.get('location'),null);
  }
});
test('public landing ignores even present/duplicate/invalid cookies without reading values or touching authority/app/assets',async()=>{
  for(const cookie of ['',syntheticCookie,syntheticCookie+'; '+syntheticCookie,'__Host-map-session=invalid']){
    const f=navigationFixture(createIndependentWorker);
    const req=new Request(syntheticOrigin+'/?return_to=https://evil.invalid',{headers:{...navigationHeaders,cookie}});
    const get=req.headers.get.bind(req.headers);
    req.headers.get=name=>{assert.notEqual(name.toLowerCase(),'cookie','public entry must not read a cookie');return get(name);};
    const r=await f.worker.fetch(req,f.env,{});assert.equal(await r.text(),publicEntryHtml);
    assert.deepEqual(f.calls,{authority:0,app:0,assets:0});assert.equal(r.headers.get('set-cookie'),null);
  }
});
test('landing is a fixed no-store document with exact style hash, one exact hashed navigation script, no forms/assets/refresh and one local link',async()=>{
  const f=navigationFixture(createIndependentWorker),r=await f.fetch(navigationCases[0]);
  assert.equal(r.headers.get('content-security-policy'),publicEntryCsp);
  const style=publicEntryHtml.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert(publicEntryCsp.includes("'sha256-"+createHash('sha256').update(style).digest('base64')+"'"));
  for(const value of ["default-src 'none'","form-action 'none'","base-uri 'none'","frame-ancestors 'none'"])assert(publicEntryCsp.includes(value));
  assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('x-frame-options'),'DENY');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.match(r.headers.get('vary'),/Sec-Fetch-Site/);
  assert.deepEqual([...publicEntryHtml.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),['/']);
  const scripts=[...publicEntryHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)];assert.equal(scripts.length,1);assert.equal(scripts[0][1],publicEntryScript);assert(publicEntryCsp.includes("script-src 'sha256-"+createHash('sha256').update(publicEntryScript).digest('base64')+"'"));assert.doesNotMatch(publicEntryCsp,/unsafe-inline|unsafe-eval/);
  assert.doesNotMatch(publicEntryHtml,/<form|<input|<img|<link|<iframe|http-equiv|https?:\/\/|untrusted-marker|return_to/i);
});
test('a separately committed same-origin continuation retains auth; a repeated cross-site request stays public, never redirects in a loop',async()=>{
  const f=navigationFixture(createIndependentWorker);
  for(let i=0;i<2;i++){const entry=await f.fetch({...navigationCases[0],cookie:true});assert.equal(entry.status,200);assert.equal(entry.headers.get('location'),null);assert.equal(await entry.text(),publicEntryHtml);}
  assert.deepEqual(f.calls,{authority:0,app:0,assets:0});
  const continued=await f.fetch({path:'/',cookie:true,headers:{'sec-fetch-site':'same-origin','sec-fetch-mode':'navigate','sec-fetch-dest':'document'}});
  assert.equal(continued.status,200);assert.equal(await continued.text(),'private synthetic app');assert.deepEqual(f.calls,{authority:1,app:1,assets:0});
  // These are explicit synthetic metadata/cookie inputs, not browser behavior.
});
test('public entry has no authority dependency, while normal private requests still fail closed if it is unavailable',async()=>{
  const f=navigationFixture(createIndependentWorker);f.env.MAP_AUTHORITY={idFromName:()=>{throw Error('synthetic unavailable');}};
  assert.equal((await f.fetch(navigationCases[0])).status,200);
  assert.equal((await f.fetch({path:'/',cookie:true,headers:{'sec-fetch-site':'same-origin'}})).status,503);
  f.env.MAP_ORIGIN='https://other.example.invalid';assert.equal((await f.fetch(navigationCases[0])).status,403);
});


test('provider-enabled map policy preserves the fixed cross-site entry response',async()=>{
  const f=navigationFixture(app=>withProviderReferrer(createIndependentWorker(app)));
  const r=await f.fetch(navigationCases[0]);
  assert.equal(r.status,200);assert.equal(await r.text(),publicEntryHtml);
  assert.equal(r.headers.get('referrer-policy'),'no-referrer');
  assert.equal(r.headers.get('content-security-policy'),publicEntryCsp);
  assert.deepEqual(f.calls,{authority:0,app:0,assets:0});
});
