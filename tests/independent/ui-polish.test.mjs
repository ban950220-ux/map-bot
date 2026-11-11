import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {publicEntryHtml,publicEntryStyle,publicEntryScript,publicEntryCsp} from '../../independent/public-entry.mjs';
import {createIndependentWorker} from '../../independent/auth.mjs';

test('compact public entry keeps an immediate manual path and accessible progress',()=>{
  assert.match(publicEntryHtml,/<h1>MAP<\/h1>/);
  assert.match(publicEntryHtml,/role="status">열고 있어요/);
  assert.match(publicEntryHtml,/<a href="\/" rel="noreferrer">MAP 열기<\/a>/);
  assert.match(publicEntryHtml,/<noscript><p>자동 이동을 사용할 수 없습니다/);
  assert.doesNotMatch(publicEntryHtml,/<form|<input|https?:\/\//);
  assert.match(publicEntryStyle,/max-width:340px/);
  assert.match(publicEntryStyle,/min-height:44px/);
  assert.match(publicEntryStyle,/prefers-reduced-motion:reduce/);
});

test('public entry hashes match exact assets and retain one fixed navigation without delay',()=>{
  for(const [type,value] of [['style',publicEntryStyle],['script',publicEntryScript]]){
    const hash=createHash('sha256').update(value).digest('base64');
    assert(publicEntryCsp.includes(`${type}-src 'sha256-${hash}'`));
  }
  assert.match(publicEntryScript,/location\.replace\('\/'\)/);
  assert.doesNotMatch(publicEntryScript,/setTimeout|setInterval|referrer|search|hash|fetch\(/);
  assert.match(publicEntryCsp,/default-src 'none'.*form-action 'none'.*frame-ancestors 'none'/);
});

test('login keeps visible password distinction, original form and optional explanation',async()=>{
  const worker=createIndependentWorker({fetch(){throw Error('NO_APP');}});
  const r=await worker.fetch(new Request('https://map.invalid/auth/login'),{MAP_ORIGIN:'https://map.invalid',MAP_AUTH_GENERATION:'1',MAP_AUTHORITY:{}},{});
  const html=await r.text();
  assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null);
  assert.match(html,/<p class="hint"[^>]*>MAP 전용 비밀번호를 사용하세요\.<br>ChatGPT 비밀번호를 입력하지 마세요\.<\/p>/);
  assert.match(html,/<form action="\/auth\/login" method="post">/);
  assert.match(html,/type="password" required maxlength="256" autocomplete="current-password"/);
  assert.match(html,/<details><summary>암호 설정 안내<\/summary>/);
  assert.match(html,/<details><summary>설치 안내<\/summary>/);
  assert.doesNotMatch(html,/<details[^>]*\bopen\b|value=|https?:\/\//);
});

test('installation diagnostics remain available without an expanded default panel',async()=>{
  const source=await readFile(new URL('../../independent/InstallStatus.tsx',import.meta.url),'utf8');
  assert.match(source,/return <details[^>]*><summary>설치 및 앱 정보<\/summary>/);
  assert.doesNotMatch(source,/<details[^>]*\bopen\b/);
  for(const action of ['onClick={install}','onClick={checkWorkerVersion}','onClick={checkWorkerUpdate}'])assert(source.includes(action));
  assert(source.includes("navigator.serviceWorker.register('/sw.js', {scope:'/', updateViaCache:'none'})"));
  assert(source.includes("window.addEventListener('beforeinstallprompt', onPrompt)"));
});
