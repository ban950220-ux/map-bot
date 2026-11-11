import { loginPwaScript, loginPwaCsp } from './login-pwa.mjs';
import { isPublicEntryNavigation, publicEntryHtml, publicEntryCsp } from './public-entry.mjs';
import {cookieSeconds} from './session-policy.mjs';
// Independent owner boundary. Never mounted by the Sites build.
export { passwordHash } from './crypto.mjs';
const cookieName = '__Host-map-session';
const publicPaths = new Set(['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/favicon.svg', '/sw.js']);
const noStore = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
async function authority(env, action, payload) {
  try {
    const generation = Number(env.MAP_AUTH_GENERATION);
    if (!Number.isSafeInteger(generation) || generation < 1 || !env.MAP_AUTHORITY) return {status:503,data:{error:'Independent auth is not configured'}};
    const stub=env.MAP_AUTHORITY.get(env.MAP_AUTHORITY.idFromName('map-owner-v1'));
    const r=await stub.fetch('https://map-auth.internal/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,generation})});
    if (![200,401,429].includes(r.status)) return {status:503,data:{error:'Auth authority unavailable'}};
    return {status:r.status,data:await r.json()};
  } catch { return {status:503,data:{error:'Auth authority unavailable'}}; }
}
function authFailure(result) { return response(result.data.error || 'Auth authority unavailable',result.status,result.status===429?{'Retry-After':'300'}:{}); }
async function readLimitedForm(request) {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks = []; let length = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    length += value.byteLength;
    if (length > 2048) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}
function response(body, status = 200, headers = {}) { return new Response(body, { status, headers: { ...noStore, ...headers } }); }
function redirect(location, headers = {}) { return response(null, 303, { Location: location, ...headers }); }
function cookie(value, maxAge) { return `${cookieName}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`; }
function persistentCookie(value,expiresAt,serverNow,limitMs){
  const seconds=Number.isSafeInteger(serverNow)?cookieSeconds(expiresAt,serverNow,limitMs):null;
  return seconds===null?null:cookie(value,seconds)+`; Expires=${new Date(expiresAt).toUTCString()}`;
}
function loginHtml(localSyntheticTest) {
  const notice = localSyntheticTest
    ? '<section class="test-notice" role="alert"><h2>로컬 합성 테스트 전용</h2><p>실제 계정·데이터가 없는 테스트 화면입니다. 실제 비밀번호를 입력하지 마세요.</p><p>안내받은 시험용 자격만 사용하세요. ChatGPT 비밀번호를 사용하지 마세요.</p></section>'
    : '';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png"><title>${localSyntheticTest ? 'MAP 로컬 합성 테스트 로그인' : 'MAP 로그인'}</title><style>*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:24px;background:#f5f7fb;color:#183449;font:16px/1.5 system-ui,sans-serif}main{width:100%;max-width:380px;padding:28px;background:#fff;border:1px solid #e4eaf1;border-radius:24px;box-shadow:0 12px 40px #18344908}.brand{margin:0;font-size:24px;letter-spacing:.12em}h2{font-size:20px;margin:20px 0 16px}.hint{font-size:14px;color:#536779;margin:0 0 20px}label{display:block;font-size:14px;font-weight:600}input,button{display:block;width:100%;font:inherit;min-height:48px;border-radius:10px}input{margin:8px 0 16px;padding:12px;border:1px solid #b6c4d2;background:#fff;color:#183449}button{padding:12px;border:0;background:#183449;color:#fff;font-weight:650;cursor:pointer}input:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid #8cb8dc;outline-offset:3px}details{margin-top:18px;font-size:13px;color:#536779}summary{min-height:36px;cursor:pointer;padding:8px 0}details p{margin:8px 0}.test-notice{border:2px solid #9b3500;padding:12px;margin:20px 0;background:#fff2e8;color:#742c08}.test-notice h2{font-size:16px;margin:0 0 8px}.test-notice p{font-size:14px;margin:8px 0}</style></head><body><main><h1 class="brand">MAP</h1>${notice}<h2>로그인</h2><p class="hint" role="note" aria-label="MAP 전용 인증">MAP 전용 비밀번호를 사용하세요.<br>ChatGPT 비밀번호를 입력하지 마세요.</p><form action="/auth/login" method="post"><label for="password">MAP 전용 비밀번호</label><input id="password" name="password" type="password" required maxlength="256" autocomplete="${localSyntheticTest ? 'off' : 'current-password'}"><button>로그인</button></form><details><summary>암호 설정 안내</summary><p>ChatGPT 계정 로그인과 연결되지 않습니다. 설정한 적이 없다면 입력을 멈추고 설정 안내를 확인하세요.</p></details><details><summary>설치 안내</summary><p id="pwa-status" role="status">설치 준비 확인 중</p><p>온라인에서 이용할 수 있습니다.</p></details><script>${loginPwaScript}</script></main></body></html>`;
}
export function createIndependentWorker(app) {
  return { async fetch(request, env, ctx) {
    const url = new URL(request.url);
    let origin;
    try { origin = new URL(env.MAP_ORIGIN); } catch { return response('Independent auth is not configured', 503); }
    const loopback = ['127.0.0.1', 'localhost'].includes(origin.hostname);
    if (origin.origin !== env.MAP_ORIGIN || origin.origin !== url.origin || (origin.protocol !== 'https:' && !loopback)) return response('Invalid origin', 403);
    if ([...request.headers.keys()].some(name => name.startsWith('oai-') || name.startsWith('x-map-'))) return response('Untrusted identity header', 400);
    const requestOrigin=request.headers.get('origin');
    if (requestOrigin!==null && requestOrigin!==origin.origin) return response('Origin required',403);
    if (request.headers.get('sec-fetch-site') === 'cross-site') {
      // Allow only a non-personal document to establish a same-origin entry.
      // Do not inspect cookies or verify/extend a session on this branch.
      if (isPublicEntryNavigation(request,url)) return response(publicEntryHtml,200,{
        'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':publicEntryCsp,
        'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
        'Vary':'Sec-Fetch-Site, Sec-Fetch-Mode, Sec-Fetch-Dest, Origin'
      });
      return response('Cross-site request denied',403);
    }
    const mutation = !['GET', 'HEAD'].includes(request.method);
    if (mutation && request.headers.get('origin') !== origin.origin) return response('Origin required', 403);
    if (publicPaths.has(url.pathname) || (/^\/_next\/static\/[a-zA-Z0-9_./-]+\.(js|css|woff2?)$/.test(url.pathname))) {
      if (!['GET', 'HEAD'].includes(request.method)) return response('Method not allowed', 405);
      const asset = await env.ASSETS.fetch(request);
      const headers = new Headers(asset.headers); Object.entries(noStore).forEach(([k,v]) => headers.set(k,v));
      if (url.pathname === '/sw.js') { headers.set('Content-Type', 'text/javascript'); headers.set('Service-Worker-Allowed', '/'); }
      if (url.pathname === '/manifest.webmanifest') headers.set('Content-Type', 'application/manifest+json');
      return new Response(asset.body, { status: asset.status, headers });
    }
    if (!env.MAP_AUTHORITY || !Number.isSafeInteger(Number(env.MAP_AUTH_GENERATION)) || Number(env.MAP_AUTH_GENERATION) < 1) return response('Independent auth is not configured', 503);
    const matches = (request.headers.get('cookie') || '').split(';').map(v => v.trim()).filter(v => v.startsWith(cookieName + '='));
    const token = matches.length === 1 ? matches[0].slice(cookieName.length + 1) : '';
    if (url.pathname === '/signin-with-chatgpt' || url.pathname === '/signout-with-chatgpt') return redirect('/auth/login');
    if (url.pathname === '/auth/login') {
      if (request.method === 'GET') {
        // Reopening a login URL is not proof of expiry. Reuse only a live,
        // authoritative session; never extend it or trust a return_to parameter.
        if (/^[a-f0-9]{64}$/.test(token)) {
          const verified=await authority(env,'verify',{token});
          if(verified.status!==200) return authFailure(verified);
          if(verified.data.authenticated===true) return redirect('/');
        }
        return response(loginHtml(loopback && env.MAP_LOCAL_SYNTHETIC_TEST === '1'), 200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': loginPwaCsp });
      }
      if (request.method !== 'POST') return response('Method not allowed', 405);
      if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return response('Invalid form', 415);
      const text = await readLimitedForm(request); if (text === null) return response('Form too large', 413);
      const password = new URLSearchParams(text).get('password') || '';
      if (!password || password.length > 256) return response('로그인 실패. 뒤로 가서 다시 시도해 주세요.',401);
      const login=await authority(env,'login',{password});
      if(login.status!==200) return authFailure(login);
      const freshToken=login.data.token;
      if(typeof freshToken!=='string' || !/^[a-f0-9]{64}$/.test(freshToken)) return response('Auth authority unavailable',503);
      const header=persistentCookie(freshToken,login.data.expiresAt,login.data.serverNow,login.data.cookieLimitMs);
      return header===null?response('Auth authority unavailable',503):redirect('/',{'Set-Cookie':header});
    }
    if(url.pathname==='/auth/session/refresh'){
      if(request.method!=='POST')return response('Method not allowed',405);
      // No caller TTL/target/body is accepted. Only an existing server session.
      if(!/^[a-f0-9]{64}$/.test(token))return response('Owner session required',401);
      const refreshed=await authority(env,'refresh',{token});
      if(refreshed.status!==200)return authFailure(refreshed);
      if(refreshed.data.authenticated!==true)return response('Owner session required',401);
      const header=refreshed.data.renewed===true?persistentCookie(token,refreshed.data.expiresAt,refreshed.data.serverNow,refreshed.data.cookieLimitMs):null;
      if(refreshed.data.renewed===true&&header===null)return response('Auth authority unavailable',503);
      const renewable=refreshed.data.renewable===true,delay=refreshed.data.refreshAfterMs;
      return response(JSON.stringify({authenticated:true,renewed:refreshed.data.renewed===true,legacy:refreshed.data.legacy===true,renewable,refreshAfterMs:renewable&&Number.isSafeInteger(delay)&&delay>0?delay:null}),200,{'Content-Type':'application/json',...(header?{'Set-Cookie':header}:{})});
    }
    if(url.pathname==='/auth/sessions/revoke-others'){
      if(request.method!=='POST')return response('Method not allowed',405);
      if(!/^[a-f0-9]{64}$/.test(token))return response('Owner session required',401);
      if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return response('Invalid form',415);
      const text=await readLimitedForm(request);if(text===null)return response('Form too large',413);
      const revoked=await authority(env,'revoke-others',{token,password:new URLSearchParams(text).get('password')||''});
      if(revoked.status!==200)return authFailure(revoked);
      return revoked.data.revoked===true?redirect('/'):response('Auth authority unavailable',503);
    }
    if (url.pathname === '/auth/logout') {
      if (request.method !== 'POST') return response('Method not allowed', 405);
      const logout=await authority(env,'logout',{token});
      // Never claim logout succeeded if the durable revocation did not commit.
      if(logout.status!==200 || logout.data.revoked!==true) return response('로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.',503);
      return redirect('/auth/login', { 'Set-Cookie': cookie('', 0), 'Clear-Site-Data': '"cache", "storage"' });
    }
    const verified=await authority(env,'verify',{token});
    if(verified.status!==200) return authFailure(verified);
    if(verified.data.authenticated!==true) return url.pathname.startsWith('/api/') ? response(JSON.stringify({ error: '소유자 로그인이 필요합니다.' }), 401, { 'Content-Type': 'application/json' }) : redirect('/auth/login');
    const headers = new Headers(request.headers);
    headers.delete('cookie'); headers.set('x-map-owner', 'verified-owner');
    const upstream = await app.fetch(new Request(request, { headers }), env, ctx);
    const resultHeaders = new Headers(upstream.headers);
    Object.entries(noStore).forEach(([k,v]) => resultHeaders.set(k,v));
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: resultHeaders });
  } };
}
