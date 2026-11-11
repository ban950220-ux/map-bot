// Bounded public-place connectivity check. No retry, pagination, cache or Google.
export const smokeConfirmation='run-public-smoke-v1';
export function providerConfigured(env){return ['KAKAO_REST_API_KEY','NAVER_MAPS_CLIENT_ID','NAVER_MAPS_CLIENT_SECRET'].every(k=>typeof env[k]==='string'&&env[k].trim().length>0);}
class CheckFailure extends Error{constructor(kind){super(kind);this.kind=kind;}}
async function boundedJson(response){
 if(!response.body)throw new CheckFailure('invalid-response');
 const reader=response.body.getReader(),chunks=[];let length=0;
 while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>262144){await reader.cancel();throw new CheckFailure('response-too-large');}chunks.push(value);}
 const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new CheckFailure('invalid-response');}
}
function point(x,y){const lon=Number(x),lat=Number(y);if(!Number.isFinite(lon)||!Number.isFinite(lat)||lon<126||lon>128||lat<36||lat>38)throw new CheckFailure('invalid-public-result');return [lon,lat];}
export async function runPublicProviderSmoke(env,transport=fetch){
 const stages=[];let calls=0;
 if(!providerConfigured(env))return {ok:false,calls,googleCalls:0,category:'configuration-missing',stages};
 async function get(provider,kind,url,headers,validate){
  const stage={provider,kind,httpStatus:null,validated:false};stages.push(stage);calls++;
  try{
   const response=await transport(url,{method:'GET',headers,redirect:'manual',signal:AbortSignal.timeout(10000)});
   stage.httpStatus=response.status;
   if(!response.ok)throw new CheckFailure(response.status>=300&&response.status<400?'redirect-blocked':'upstream-http');
   const value=validate(await boundedJson(response));stage.validated=true;return value;
  }catch(error){stage.category=error instanceof CheckFailure?error.kind:'network-or-timeout-uncertain';throw error;}
 }
 try{
  const kakao=new URL('https://dapi.kakao.com/v2/local/search/keyword.json');kakao.searchParams.set('query','서울시청');kakao.searchParams.set('size','1');
  const start=await get('kakao','keyword',kakao,{Authorization:'KakaoAK '+env.KAKAO_REST_API_KEY},data=>{if(!Array.isArray(data.documents)||!data.documents.length)throw new CheckFailure('no-public-result');return point(data.documents[0].x,data.documents[0].y);});
  const headers={'x-ncp-apigw-api-key-id':env.NAVER_MAPS_CLIENT_ID,'x-ncp-apigw-api-key':env.NAVER_MAPS_CLIENT_SECRET};
  const geocode=new URL('https://maps.apigw.ntruss.com/map-geocode/v2/geocode');geocode.searchParams.set('query','서울특별시 종로구 사직로 161');
  const goal=await get('naver','geocode',geocode,headers,data=>{if(data.status!=='OK'||!Array.isArray(data.addresses)||!data.addresses.length)throw new CheckFailure('no-public-result');return point(data.addresses[0].x,data.addresses[0].y);});
  const directions=new URL('https://maps.apigw.ntruss.com/map-direction/v1/driving');directions.searchParams.set('start',start.join(','));directions.searchParams.set('goal',goal.join(','));directions.searchParams.set('option','trafast');directions.searchParams.set('cartype','1');
  await get('naver','directions5',directions,headers,data=>{const summary=data.route?.trafast?.[0]?.summary;if(data.code!==0||!summary||!Number.isFinite(summary.distance)||summary.distance<0||!Number.isFinite(summary.duration)||summary.duration<0)throw new CheckFailure('invalid-route-result');return true;});
  return {ok:true,calls,googleCalls:0,stages};
 }catch{return {ok:false,calls,googleCalls:0,category:stages.at(-1)?.category||'check-failed',stages};}
}
