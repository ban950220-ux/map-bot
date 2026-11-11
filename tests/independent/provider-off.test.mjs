import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProviderOffApp} from '../../independent/provider-off.mjs';
test('all provider APIs are denied regardless of supplied credentials and without delegating',async()=>{
  let calls=0;const worker=createProviderOffApp({fetch:async()=>{calls++;return new Response('app');}});
  const env={NAVER_MAPS_CLIENT_SECRET:'synthetic-accidental-key',KAKAO_REST_API_KEY:'synthetic-accidental-key',GOOGLE_MAPS_API_KEY:'synthetic-accidental-key'};
  for(const p of ['/api/geocode','/api/places','/api/nearby-routes','/api/compare','/api/store-parking','/api/unknown','/%61pi/geocode','/api%2Fgeocode','//api/geocode','/']) {
    const r=await worker.fetch(new Request('https://preview.invalid'+p,{method:'POST'}),env,{});assert.equal(r.status,403);assert.equal((await r.json()).code,'PROVIDERS_DISABLED');
  }
  const status=await worker.fetch(new Request('https://preview.invalid/api/status'),env,{});assert.equal((await status.json()).mapClientId,'');assert.equal(calls,0);
  const page=await worker.fetch(new Request('https://preview.invalid/'),env,{});assert.equal(calls,1);assert.match(page.headers.get('content-security-policy'),/connect-src 'self'/);
});
