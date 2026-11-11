// Dedicated preview entry only. No flag can enable real providers in this build.
export const previewCsp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";
export function createProviderOffApp(app) {
  return { async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/status' && request.method === 'GET') {
      return Response.json({connected:false,placesConnected:false,mapClientId:'',previewMode:'provider-off'},
        {headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
    }
    // Exact page allowlist prevents encoded API paths or server-action POSTs
    // from being reinterpreted by the underlying framework router.
    if (!['/','/install','/privacy','/terms'].includes(url.pathname) || !['GET','HEAD'].includes(request.method)) {
      return Response.json({error:'이 미리보기는 지도 제공자 호출이 비활성화되어 있습니다.',code:'PROVIDERS_DISABLED'},
        {status:403,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
    }
    const r=await app.fetch(request,env,ctx);const headers=new Headers(r.headers);
    headers.set('Content-Security-Policy',previewCsp);
    headers.set('X-MAP-Preview','provider-off');
    return new Response(r.body,{status:r.status,statusText:r.statusText,headers});
  } };
}
