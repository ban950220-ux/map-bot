import {createProviderOffApp,previewCsp} from './provider-off.mjs';
import {providerConfigured,runPublicProviderSmoke,smokeConfirmation} from './provider-smoke.mjs';
export const providerCheckMode='approved-public-smoke-v1';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':previewCsp,'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};
function json(body,status=200){return Response.json(body,{status,headers});}
export function createProviderCheckApp(app,transport=fetch){
 const off=createProviderOffApp(app);
 return {async fetch(request,env,ctx){
  if(env.MAP_PROVIDER_CHECK_MODE!==providerCheckMode)return json({code:'PROVIDER_CHECK_NOT_ENABLED'},503);
  const url=new URL(request.url);
  if(url.pathname==='/api/status'&&request.method==='GET')return json({connected:false,placesConnected:false,mapClientId:'',previewMode:'provider-rest-check',credentialsConfigured:providerConfigured(env)});
  if(url.pathname==='/provider-check'){
   if(request.method!=='GET'||url.search)return json({code:'INVALID_CHECK_ENTRY'},405);
   const configured=providerConfigured(env);
   return new Response('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MAP 연결 확인</title><main><h1>MAP 공개 장소 연결 확인</h1><p>소유자 전용 REST 시험입니다. 일반 검색·지도 SDK·Google 호출은 차단합니다.</p><p>한 번 누르면 공개 장소로 최대 3건을 순차 요청하며, 오류가 나면 중단합니다. 결과가 불확실해도 다시 누르지 마세요.</p><form method="post" action="/api/provider-smoke"><input type="hidden" name="confirm" value="'+smokeConfirmation+'"><button'+(configured?'':' disabled')+'>공개 장소 3건 확인</button></form><p>'+(configured?'서버 설정 이름 확인됨. 실제 응답 성공은 아직 확인하지 않았습니다.':'서버 설정이 없어 실행할 수 없습니다.')+'</p><a href="/">MAP으로 돌아가기</a></main></html>',{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
  }
  if(url.pathname==='/api/provider-smoke'){
   if(request.method!=='POST')return json({code:'METHOD_NOT_ALLOWED'},405);
   if(url.search||request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded')return json({code:'INVALID_CONFIRMATION'},415);
   const reader=request.body?.getReader();let text='',size=0;
   if(reader)while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>128){await reader.cancel();return json({code:'INVALID_CONFIRMATION'},413);}text+=new TextDecoder().decode(value);}
   if(text!=='confirm='+smokeConfirmation)return json({code:'INVALID_CONFIRMATION'},400);
   const result=await runPublicProviderSmoke(env,transport);return json(result,result.ok?200:502);
  }
  const result=await off.fetch(request,env,ctx),safeHeaders=new Headers(result.headers);for(const [key,value]of Object.entries(headers))safeHeaders.set(key,value);return new Response(result.body,{status:result.status,statusText:result.statusText,headers:safeHeaders});
 }};
}
