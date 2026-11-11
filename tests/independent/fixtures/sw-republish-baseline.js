// Network-only: no Cache Storage, private HTML/API/location or credential cache.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MAP 연결 끊김</title><h1>인터넷 연결이 필요합니다</h1><p>저장된 지도·검색 결과·계정 정보는 표시하지 않습니다. 연결을 복구한 뒤 다시 여세요.</p><a href="/">다시 연결하기</a></html>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-MAP-Offline':'public-help',
      'Content-Security-Policy':"default-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'}}
  )));
});
