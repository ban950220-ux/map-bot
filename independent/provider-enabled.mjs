// Apply the existing private-app browser boundary while allowing NAVER map assets.
export const enabledCsp = "default-src 'self'; script-src 'self' 'unsafe-inline' https://oapi.map.naver.com https://map.pstatic.net https://nrbe.pstatic.net; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.naver.com https://*.naver.net https://*.pstatic.net; img-src 'self' data: blob: https://*.naver.com https://*.naver.net https://*.pstatic.net; font-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";
export function createProviderEnabledApp(app) {
  return {async fetch(request, env, ctx) {
    const result = await app.fetch(request, env, ctx);
    const headers = new Headers(result.headers);
    headers.set('Content-Security-Policy', enabledCsp);
    headers.set('X-Frame-Options', 'DENY');
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(result.body, {status:result.status, statusText:result.statusText, headers});
  }};
}
// Only authenticated map HTML needs the public origin for NAVER tile requests.
// Authentication responses and all non-map routes keep their original policy.
export function withProviderReferrer(worker) {
  return {async fetch(request, env, ctx) {
    const result = await worker.fetch(request, env, ctx);
    if (request.headers.get('sec-fetch-site') === 'cross-site' ||
        new URL(request.url).pathname !== '/' || result.status !== 200 ||
        !result.headers.get('Content-Type')?.includes('text/html')) return result;
    const headers = new Headers(result.headers);
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    return new Response(result.body, {status:result.status, statusText:result.statusText, headers});
  }};
}