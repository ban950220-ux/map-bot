import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {originalSw,candidateSw,profiles,runSwModel} from './sw-navigation-model.mjs';
test('historical SW fixture is exact; new script changes bytes but retains install/activate lifecycle only',()=>{
 assert.equal(createHash('sha256').update(originalSw).digest('hex'),'701f21a40ade5b61845777a2541ea2dc62ad9df87ff95b73f7f729bef66c752a');assert.notEqual(candidateSw,originalSw);
 assert.match(candidateSw,/skipWaiting/);assert.match(candidateSw,/clients\.claim/);assert.doesNotMatch(candidateSw,/addEventListener\(['"]fetch|respondWith|fetch\(request\)|caches\.|unregister\(/);
});
for(const profile of profiles)test('explicit SW path model: '+profile.id,async()=>{
 const before=await runSwModel(originalSw,profile),after=await runSwModel(candidateSw,profile);
 assert.equal(before.actualBrowser,false);assert.equal(after.actualBrowser,false);
 assert.equal(after.observed.swRefetches,0);assert.equal(after.observed.respondWithCalls,0);assert.equal(after.observed.browserNetworkCalls,1);assert.equal(after.observed.claimed,1);assert.equal(after.observed.skipped,1);
 assert.deepEqual(after.observed.transfers[0],{method:after.input.method,mode:after.input.mode,destination:after.input.destination,site:after.input.site});
 if(profile.offline){assert.equal(before.status,503);assert.equal(before.outcome,'CUSTOM_OFFLINE_503');assert.equal(after.status,null);assert.equal(after.outcome,'BROWSER_NETWORK_FAILURE');}
 else if(profile.site==='cross-site'&&profile.controlled&&profile.method!=='POST'&&(profile.destination??'document')==='document'){
  assert.equal(before.status,403);assert.equal(after.status,200);assert.equal(before.observed.transfers[0].destination,'');assert.equal(after.observed.transfers[0].destination,'document');assert.equal(after.outcome,'PUBLIC_ENTRY');assert.deepEqual(after.authorityAppAssets,{authority:0,app:0,assets:0});
 }else assert.equal(after.status,before.status);
});
test('cold evaluation and update lifecycle keep native delegation; this is not a browser update/restart observation',async()=>{
 for(let i=0;i<2;i++){const r=await runSwModel(candidateSw,profiles[1]);assert.equal(r.status,200);assert.equal(r.observed.swRefetches,0);assert.equal(r.observed.claimed,1);}
});
test('manifest identity/scope and public same-path registration contract remain unchanged',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../../public/manifest.webmanifest',import.meta.url),'utf8'));
 assert.equal(manifest.id,'/');assert.equal(manifest.start_url,'/');assert.equal(manifest.scope,'/');assert.equal(manifest.display,'standalone');
 const installer=await readFile(new URL('../../independent/login-pwa.mjs',import.meta.url),'utf8');assert.match(installer,/register\('\/sw\.js', \{scope: '\/', updateViaCache: 'none'\}\)/);
});
