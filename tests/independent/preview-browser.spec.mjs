import {test,expect} from '@playwright/test';
import {createIndependentHarness,syntheticPassword} from './harness.mjs';
let h;
test.beforeEach(async()=>{h=await createIndependentHarness({outputDirectory:'dist-preview'});});
test.afterEach(async()=>{expect(h.state.calls).toEqual([]);await h.close();expect(h.errors).toEqual([]);expect(h.state.blocked).toEqual([]);});
test('provider-off package keeps owner login, install resources and logout while refusing map calls',async({page,context})=>{
  const external=[];page.on('request',r=>{if(new URL(r.url()).origin!==h.url)external.push(new URL(r.url()).hostname);});
  await page.goto(h.url);await expect(page).toHaveURL(h.url+'/auth/login');
  await page.getByLabel('소유자 비밀번호').fill(syntheticPassword);await page.getByRole('button',{name:'로그인',exact:true}).click();
  await expect(page.getByRole('button',{name:'로그아웃',exact:true})).toBeVisible();
  const status=await page.evaluate(async()=> (await fetch('/api/status')).json());expect(status).toMatchObject({connected:false,placesConnected:false,mapClientId:'',previewMode:'provider-off'});
  for(const api of ['geocode','places','nearby-routes','compare','store-parking']) {
    const status=await page.evaluate(async name=>(await fetch('/api/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,api);expect(status).toBe(403);
  }
  for(const path of ['/%61pi/geocode','/api%2Fgeocode','/']) {
    const status=await page.evaluate(async p=>(await fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,path);expect(status).toBe(403);
  }
  for(const file of ['manifest.webmanifest','icon-192.png','icon-512.png','sw.js'])expect((await context.request.get(h.url+'/'+file)).status()).toBe(200);
  await page.getByRole('link',{name:'앱 설치 안내'}).click();await expect(page.getByRole('heading',{name:'가까운 한 끼 앱 설치'})).toBeVisible();await page.goBack();await expect(page.getByLabel('출발지',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>caches.keys())).toEqual([]);expect(external).toEqual([]);
  await page.getByRole('button',{name:'로그아웃',exact:true}).click();await expect(page).toHaveURL(h.url+'/auth/login');
});
