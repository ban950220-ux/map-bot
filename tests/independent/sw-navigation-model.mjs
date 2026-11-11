// Spec-informed model, not a browser implementation or Android header capture.
import {runInNewContext} from 'node:vm';
import {readFile} from 'node:fs/promises';
import {createIndependentWorker} from '../../independent/auth.mjs';
import {publicEntryHtml} from '../../independent/public-entry.mjs';
import {navigationFixture,syntheticOrigin} from './navigation-cases.mjs';
export const originalSw=await readFile(new URL('./fixtures/sw-republish-baseline.js',import.meta.url),'utf8');
export const candidateSw=await readFile(new URL('../../independent/sw.js',import.meta.url),'utf8');
export const profiles=[
 {id:'cross-site-uncontrolled-root',site:'cross-site',controlled:false},
 {id:'cross-site-controlled-root',site:'cross-site',controlled:true},
 {id:'cross-site-controlled-login',site:'cross-site',controlled:true,path:'/auth/login'},
 {id:'same-origin-controlled-root',site:'same-origin',controlled:true},
 {id:'none-controlled-root',site:'none',controlled:true},
 {id:'cross-site-write',site:'cross-site',controlled:true,method:'POST'},
 {id:'cross-site-api',site:'cross-site',controlled:true,path:'/api/status',mode:'cors',destination:''},
 {id:'cross-site-iframe',site:'cross-site',controlled:true,destination:'iframe'},
 {id:'same-origin-asset',site:'same-origin',controlled:true,path:'/manifest.webmanifest',mode:'cors',destination:'manifest'},
 {id:'controlled-network-failure',site:'cross-site',controlled:true,offline:true}
];
export async function runSwModel(source,profile){
 const f=navigationFixture(createIndependentWorker),listeners={},observed={swRefetches:0,browserNetworkCalls:0,respondWithCalls:0,skipped:0,claimed:0,transfers:[]};
 const input={method:profile.method||'GET',mode:profile.mode||'navigate',destination:profile.destination??'document',site:profile.site,path:profile.path||'/',url:syntheticOrigin+(profile.path||'/')};
 const server=async metadata=>{
  observed.transfers.push({method:metadata.method,mode:metadata.mode,destination:metadata.destination,site:metadata.site});
  if(profile.offline)throw Error('synthetic network failure');
  return f.fetch({path:input.path,method:metadata.method,cookie:true,headers:{'sec-fetch-site':metadata.site,'sec-fetch-mode':metadata.mode,'sec-fetch-dest':metadata.destination||'empty',...(metadata.method==='POST'?{origin:syntheticOrigin}:{})}});
 };
 // For fetch(request) with empty init: model destination default empty while
 // retaining mode/origin/site. Site retention is an explicit scenario input;
 // no claim is made about the user's actual Chromium metadata/redirect chain.
 runInNewContext(source,{self:{location:{origin:syntheticOrigin},addEventListener:(n,fn)=>listeners[n]=fn,skipWaiting:()=>{observed.skipped++;},clients:{claim:()=>{observed.claimed++;}}},URL,Response,fetch:async req=>{observed.swRefetches++;return server({...input,method:req.method,mode:req.mode,destination:''});}});
 listeners.install?.();listeners.activate?.({waitUntil(){}});
 let pending;
 if(profile.controlled)listeners.fetch?.({request:input,respondWith(value){observed.respondWithCalls++;pending=value;}});
 let status,outcome;
 try{const response=pending?await pending:await (async()=>{observed.browserNetworkCalls++;return server(input);})();status=response.status;const body=await response.text();outcome=body==='Cross-site request denied'?'CROSS_SITE_DENIED':body===publicEntryHtml?'PUBLIC_ENTRY':response.headers.get('x-map-offline')==='public-help'?'CUSTOM_OFFLINE_503':'OTHER';}
 catch{status=null;outcome='BROWSER_NETWORK_FAILURE';}
 return {id:profile.id,input:{method:input.method,mode:input.mode,destination:input.destination,site:input.site},status,outcome,observed,authorityAppAssets:f.calls,actualBrowser:false};
}
