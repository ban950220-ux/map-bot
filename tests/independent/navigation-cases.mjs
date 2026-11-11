// Fixed synthetic requests. Never collect a device cookie, password or owner ID.
export const syntheticOrigin='https://map.example.invalid';
export const syntheticCookie='__Host-map-session='+'a'.repeat(64);
export const navigationHeaders={'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'};
const denied={status:403,authority:0,app:0,assets:0};
const landing={status:200,authority:0,app:0,assets:0};
const privatePage={status:200,authority:1,app:1,assets:0};
export const navigationCases=[
  ...['/','/auth/login','/signin-with-chatgpt','/install'].flatMap(path=>[
    {id:'entry-no-activation:'+path,path,headers:{...navigationHeaders},baseline:denied,candidate:landing},
    {id:'entry-with-activation:'+path,path,headers:{...navigationHeaders,'sec-fetch-user':'?1'},cookie:true,baseline:denied,candidate:landing}
  ]),
  {id:'entry-untrusted-query',path:'/?return_to=https://evil.invalid&password=untrusted-marker',headers:navigationHeaders,cookie:true,baseline:denied,candidate:landing},
  ...[
    ['api-fetch','/api/status',{'sec-fetch-mode':'cors','sec-fetch-dest':'empty'}],
    ['api-navigation','/api/status',{}],['manifest-navigation','/manifest.webmanifest',{}],
    ['manifest-subresource','/manifest.webmanifest',{'sec-fetch-mode':'cors','sec-fetch-dest':'manifest'}],
    ['icon-navigation','/icon-192.png',{}],
    ['script-subresource','/_next/static/app.js',{'sec-fetch-mode':'no-cors','sec-fetch-dest':'script'}],
    ['iframe','/',{'sec-fetch-dest':'iframe'}],['frame','/',{'sec-fetch-dest':'frame'}],
    ['fetch-document','/',{'sec-fetch-mode':'cors'}],['navigate-empty','/',{'sec-fetch-dest':'empty'}],
    ['missing-mode','/',{'sec-fetch-mode':null}],['missing-dest','/',{'sec-fetch-dest':null}],
    ['logout-navigation','/auth/logout',{}],['signout-navigation','/signout-with-chatgpt',{}],
    ['unknown-page','/unknown',{}],['encoded-login','/auth/%6cogin',{}],['encoded-api','/api%2fstatus',{}],
    ['foreign-origin','/',{origin:'https://foreign.example.invalid'}],['null-origin','/',{origin:'null'}]
  ].map(([id,path,overrides])=>({id,path,headers:Object.fromEntries(Object.entries({...navigationHeaders,...overrides}).filter(([,v])=>v!==null)),cookie:true,baseline:denied,candidate:denied})),
  ...[['HEAD','/'],['POST','/'],['POST','/auth/login'],['POST','/auth/logout'],['OPTIONS','/']].map(([method,path])=>({id:method+':'+path,path,method,headers:{...navigationHeaders,origin:syntheticOrigin},cookie:true,baseline:denied,candidate:denied})),
  ...['x-map-owner','oai-authenticated-user-id'].map(header=>({id:'forged:'+header,path:'/',headers:{...navigationHeaders,[header]:'forged'},cookie:true,baseline:{...denied,status:400},candidate:{...denied,status:400}})),
  ...['same-origin','none',null].map(site=>({id:'retained-private:'+site,path:'/',headers:site?{'sec-fetch-site':site}:{},cookie:true,baseline:privatePage,candidate:privatePage})),
  {id:'same-origin-live-login',path:'/auth/login',headers:{'sec-fetch-site':'same-origin'},cookie:true,baseline:{...denied,status:303,authority:1},candidate:{...denied,status:303,authority:1}},
  {id:'same-origin-anonymous',path:'/',headers:{'sec-fetch-site':'same-origin'},baseline:{...denied,status:303,authority:1},candidate:{...denied,status:303,authority:1}},
  ...['same-origin','same-site'].map(site=>({id:'foreign-origin-private:'+site,path:'/',headers:{'sec-fetch-site':site,origin:'https://foreign.example.invalid'},cookie:true,baseline:privatePage,candidate:denied})),
  {id:'foreign-origin-post',path:'/auth/login',method:'POST',headers:{'sec-fetch-site':'same-origin',origin:'https://foreign.example.invalid'},cookie:true,baseline:denied,candidate:denied}
];

export function navigationFixture(createWorker){
  const calls={authority:0,app:0,assets:0};
  const env={MAP_ORIGIN:syntheticOrigin,MAP_AUTH_GENERATION:'1',
    MAP_AUTHORITY:{idFromName:()=>0,get:()=>({fetch:async(_url,init)=>{
      calls.authority++;const data=JSON.parse(init.body);
      return Response.json({authenticated:data.token==='a'.repeat(64)});
    }})},
    ASSETS:{fetch:async()=>{calls.assets++;return new Response('public synthetic asset');}}
  };
  const worker=createWorker({fetch:async()=>{calls.app++;return new Response('private synthetic app');}});
  const request=row=>new Request(syntheticOrigin+row.path,{method:row.method||'GET',headers:{...row.headers,...(row.cookie?{cookie:syntheticCookie}:{})}});
  return {env,calls,worker,request,fetch:row=>worker.fetch(request(row),env,{})};
}
