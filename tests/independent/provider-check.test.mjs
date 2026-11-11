import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runPublicProviderSmoke,smokeConfirmation} from '../../independent/provider-smoke.mjs';
import {createProviderCheckApp,providerCheckMode} from '../../independent/provider-check.mjs';
import {createIndependentWorker} from '../../independent/auth.mjs';
const env={KAKAO_REST_API_KEY:'fixed-kakao-fixture',NAVER_MAPS_CLIENT_ID:'fixed-naver-fixture',NAVER_MAPS_CLIENT_SECRET:'fixed-naver-secret-fixture',MAP_PROVIDER_CHECK_MODE:providerCheckMode};
const data=[{documents:[{x:'126.978',y:'37.566'}]},{status:'OK',addresses:[{x:'126.977',y:'37.579'}]},{code:0,route:{trafast:[{summary:{distance:1800,duration:600000}}]}}];
const fixture=(failure=-1,kind='http')=>{const calls=[];return {calls,fetch:async(url,init)=>{const i=calls.length;calls.push({url:new URL(url),init});if(i===failure){if(kind==='throw')throw Error('fixture detail must not leak');if(kind==='redirect')return new Response(null,{status:302,headers:{location:'https://untrusted.invalid'}});if(kind==='large')return new Response('x'.repeat(262145));return new Response('upstream detail must not leak',{status:403});}return Response.json(data[i]);}};};
test('exactly three fixed public-place GET calls, safe result only, credentials server-only',async()=>{
 const f=fixture(),r=await runPublicProviderSmoke(env,f.fetch);assert.equal(r.ok,true);assert.equal(r.calls,3);assert.equal(r.googleCalls,0);assert(r.stages.every(s=>s.validated));
 assert.deepEqual(f.calls.map(c=>c.url.origin+c.url.pathname),['https://dapi.kakao.com/v2/local/search/keyword.json','https://maps.apigw.ntruss.com/map-geocode/v2/geocode','https://maps.apigw.ntruss.com/map-direction/v1/driving']);
 assert.equal(f.calls[0].url.searchParams.get('query'),'서울시청');assert.equal(f.calls[0].url.searchParams.get('size'),'1');
 for(const c of f.calls){assert.equal(c.init.method,'GET');assert.equal(c.init.redirect,'manual');assert(c.init.signal);assert(!c.url.toString().includes('fixture'));}
 assert.equal(f.calls[0].init.headers.Authorization,'KakaoAK '+env.KAKAO_REST_API_KEY);assert.equal(f.calls[1].init.headers['x-ncp-apigw-api-key'],env.NAVER_MAPS_CLIENT_SECRET);
 const text=JSON.stringify(r);for(const forbidden of ['fixture','126.','37.','서울','Authorization','distance','duration'])assert(!text.includes(forbidden));
});
for(let stage=0;stage<3;stage++)for(const kind of ['http','throw','redirect','large'])test('stop without retry stage '+stage+' '+kind,async()=>{const f=fixture(stage,kind),r=await runPublicProviderSmoke(env,f.fetch);assert.equal(r.ok,false);assert.equal(r.calls,stage+1);assert.equal(f.calls.length,stage+1);assert.equal(r.stages.at(-1).validated,false);assert(!JSON.stringify(r).includes('detail'));});
test('missing credentials never fetch',async()=>{let count=0;const r=await runPublicProviderSmoke({},()=>{count++;});assert.equal(r.calls,0);assert.equal(count,0);});
test('invalid or absent provider results stop next calls',async()=>{for(const value of [{documents:[]},{documents:[{x:'0',y:'0'}]},null]){let calls=0;const r=await runPublicProviderSmoke(env,async()=>{calls++;return Response.json(value);});assert.equal(r.ok,false);assert.equal(calls,1);}});
test('check profile GET is side-effect free, SDK absent and generic provider APIs remain blocked',async()=>{let upstream=0,provider=0;const app=createProviderCheckApp({fetch:async()=>{upstream++;return new Response('page');}},async()=>{provider++;throw Error();});
 for(const p of ['/provider-check','/api/status','/']){const r=await app.fetch(new Request('https://map.invalid'+p),env,{});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.match(r.headers.get('content-security-policy'),/connect-src 'self'/);assert(!((await r.text()).includes('fixed-kakao')));}
 for(const p of ['/api/geocode','/api/places','/api/nearby-routes','/api/compare','/api/store-parking'])assert.equal((await app.fetch(new Request('https://map.invalid'+p,{method:'POST'}),env,{})).status,403);
 assert.equal(provider,0);assert.equal(upstream,1);const status=await (await app.fetch(new Request('https://map.invalid/api/status'),env,{})).json();assert.equal(status.mapClientId,'');assert.equal(status.connected,false);assert.equal(status.credentialsConfigured,true);
});
test('explicit mode and exact bounded confirmation required',async()=>{const f=fixture(),app=createProviderCheckApp({fetch:async()=>new Response('page')},f.fetch);
 assert.equal((await app.fetch(new Request('https://map.invalid/provider-check'),{},{})).status,503);
 const cases=[['GET','/api/provider-smoke',null,{}],['POST','/api/provider-smoke','bad',{'content-type':'application/x-www-form-urlencoded'}],['POST','/api/provider-smoke?target=bad','confirm='+smokeConfirmation,{'content-type':'application/x-www-form-urlencoded'}],['POST','/api/provider-smoke','x'.repeat(129),{'content-type':'application/x-www-form-urlencoded'}]];
 for(const [method,p,body,headers]of cases){const r=await app.fetch(new Request('https://map.invalid'+p,{method,headers,...(body?{body}:{})}),env,{});assert(r.status>=400);}assert.equal(f.calls.length,0);
 const r=await app.fetch(new Request('https://map.invalid/api/provider-smoke',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'confirm='+smokeConfirmation}),env,{});assert.equal(r.status,200);assert.equal(f.calls.length,3);
});
test('outer owner/auth/origin/identity boundary applies before check endpoint',async()=>{
 const f=fixture();let verified=false;const worker=createIndependentWorker(createProviderCheckApp({fetch:async()=>new Response('app')},f.fetch));
 const base={...env,MAP_ORIGIN:'https://map.invalid',MAP_AUTH_GENERATION:'1',MAP_AUTHORITY:{idFromName:()=>0,get:()=>({fetch:async()=>Response.json({authenticated:verified})})}};
 for(const headers of [{origin:'https://evil.invalid'},{origin:'https://map.invalid','sec-fetch-site':'cross-site'},{origin:'https://map.invalid','x-map-owner':'forged'},{origin:'https://map.invalid'}]){const r=await worker.fetch(new Request('https://map.invalid/api/provider-smoke',{method:'POST',headers:{...headers,'content-type':'application/x-www-form-urlencoded'},body:'confirm='+smokeConfirmation}),base,{});assert(r.status>=400);}assert.equal(f.calls.length,0);
 verified=true;const r=await worker.fetch(new Request('https://map.invalid/api/provider-smoke',{method:'POST',headers:{origin:'https://map.invalid','sec-fetch-site':'same-origin','content-type':'application/x-www-form-urlencoded'},body:'confirm='+smokeConfirmation}),base,{});assert.equal(r.status,200);assert.equal(f.calls.length,3);assert.equal(r.headers.get('set-cookie'),null);
});
