// MAP browser-network-v1. Keep the existing registration/update lifecycle.
// Intentionally no fetch handler: the browser owns navigation and its original
// mode/destination/origin metadata. Do not reissue a navigation with fetch().
// Offline navigation uses the browser's network/offline UI, not custom HTML.
// No Cache Storage, private HTML/API/location or credential cache is introduced.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
// Diagnostic version acknowledgement only: no URL, cookie, body or auth data.
self.addEventListener('message', event => {
  if (event.data?.type !== 'MAP_SW_VERSION_QUERY') return;
  event.ports?.[0]?.postMessage({type:'MAP_SW_VERSION_ACK',version:'map-browser-network-v1-20261110'});
});
