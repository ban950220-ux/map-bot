import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createIndependentWorker} from '../../independent/auth.mjs';

import {loginPwaCsp as formCsp} from '../../independent/login-pwa.mjs';
function fixture(origin, localFlag) {
  let delegated = 0;
  const worker = createIndependentWorker({fetch() { delegated++; throw new Error('Unexpected app delegation'); }});
  const env = {MAP_ORIGIN:origin, MAP_AUTH_GENERATION:'1', MAP_AUTHORITY:{get() { throw new Error('Login page must not call authority'); }},
    ...(localFlag === undefined ? {} : {MAP_LOCAL_SYNTHETIC_TEST:localFlag})};
  return {get:(headers={})=>worker.fetch(new Request(origin+'/auth/login',{headers}),env,{}),env,delegated:()=>delegated};
}

test('ordinary independent login explains MAP-only authentication and keeps the original form and CSP', async()=>{
  const f=fixture('https://map.example.invalid');
  const response=await f.get();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-security-policy'),formCsp);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('set-cookie'),null);
  const html=await response.text();
  assert.match(html,/MAP 전용 비밀번호/);
  assert.match(html,/ChatGPT 계정 로그인과 연결되지 않습니다/);
  assert.match(html,/ChatGPT 비밀번호를 입력하지 마세요/);
  assert.match(html,/설정한 적이 없다면 입력을 멈추고/);
  assert.match(html,/<form action="\/auth\/login" method="post">/);
  assert.match(html,/type="password" required maxlength="256" autocomplete="current-password"/);
  assert.doesNotMatch(html,/로컬 합성 테스트 전용|실제 계정·데이터가 없는|https?:\/\//);
  assert.equal(f.delegated(),0);
});

test('only an explicitly marked loopback test shows the synthetic warning and disables autofill', async()=>{
  for(const origin of ['http://127.0.0.1:12345','http://localhost:12345']) {
    const html=await (await fixture(origin,'1').get()).text();
    assert.match(html,/<title>MAP 로컬 합성 테스트 로그인<\/title>/);
    assert.match(html,/role="alert"/);
    assert.match(html,/로컬 합성 테스트 전용/);
    assert.match(html,/실제 계정·데이터가 없는/);
    assert.match(html,/실제 비밀번호를 입력하지 마세요/);
    assert.match(html,/안내받은 시험용 자격만 사용/);
    assert.match(html,/autocomplete="off"/);
    assert.doesNotMatch(html,/value=|https?:\/\//);
  }
  for(const [origin,flag] of [['http://127.0.0.1:12345',undefined],['http://localhost:12345','0'],['https://map.example.invalid','1']]) {
    const html=await (await fixture(origin,flag).get()).text();
    assert.match(html,/MAP 전용 인증/);
    assert.doesNotMatch(html,/로컬 합성 테스트 전용|실제 계정·데이터가 없는/);
  }
});

test('test guidance does not weaken origin, cross-site or authority configuration checks', async()=>{
  const f=fixture('http://127.0.0.1:12345','1');
  const blocked=await f.get({'sec-fetch-site':'cross-site'});
  assert.equal(blocked.status,403);
  assert.equal(await blocked.text(),'Cross-site request denied');
  f.env.MAP_ORIGIN='http://localhost:12345';
  assert.equal((await f.get()).status,403);
  f.env.MAP_ORIGIN='http://127.0.0.1:12345';
  delete f.env.MAP_AUTHORITY;
  assert.equal((await f.get()).status,503);
  assert.equal(f.delegated(),0);
});
