import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFile} from 'node:fs/promises';
import {probeControllerVersion,expectedSwVersion} from '../../independent/sw-version.mjs';
function fixture(reply){
 let channel;const sent=[];
 class Channel {constructor(){const state={closed:0,port1:{close:()=>state.closed++,onmessage:null,onmessageerror:null},port2:{close:()=>state.closed++}};channel=state;return state;}}
 const controller={postMessage(data,ports){sent.push({data,portCount:ports.length});reply?.(channel,data);}};
 return {Channel,controller,sent,get channel(){return channel;}};
}
test('exact controller/version ack is accepted and both ports close; only fixed query is sent',async()=>{
 const f=fixture(c=>c.port1.onmessage({data:{type:'MAP_SW_VERSION_ACK',version:expectedSwVersion}}));
 assert.deepEqual(await probeControllerVersion(f.controller,f.Channel),{status:'matched'});assert.equal(f.channel.closed,2);assert.deepEqual(f.sent,[{data:{type:'MAP_SW_VERSION_QUERY'},portCount:1}]);
});
test('unknown version cannot be reflected as arbitrary UI output',async()=>{
 const f=fixture(c=>c.port1.onmessage({data:{type:'MAP_SW_VERSION_ACK',version:'untrusted-marker'}}));assert.deepEqual(await probeControllerVersion(f.controller,f.Channel),{status:'mismatch'});
});
test('old worker without ack times out and closes ports; late ack cannot change settled result',async()=>{
 const f=fixture();const r=await probeControllerVersion(f.controller,f.Channel,5);assert.deepEqual(r,{status:'unknown'});assert.equal(f.channel.closed,2);f.channel.port1.onmessage({data:{type:'MAP_SW_VERSION_ACK',version:expectedSwVersion}});assert.deepEqual(r,{status:'unknown'});assert.equal(f.channel.closed,2);
});
test('wrong message type cannot satisfy the query',async()=>{
 const f=fixture(c=>c.port1.onmessage({data:{type:'OTHER',version:expectedSwVersion}}));assert.deepEqual(await probeControllerVersion(f.controller,f.Channel,5),{status:'unknown'});
});
test('uncontrolled page does not create a message channel',async()=>{
 assert.deepEqual(await probeControllerVersion(null,class{constructor(){throw Error('must not create');}}),{status:'none'});
});
test('post refusal and message decode error close ports without reading auth data',async()=>{
 const failed=fixture(()=>{throw Error('synthetic refusal');});assert.deepEqual(await probeControllerVersion(failed.controller,failed.Channel),{status:'error'});assert.equal(failed.channel.closed,2);
 const decoded=fixture(c=>c.port1.onmessageerror());assert.deepEqual(await probeControllerVersion(decoded.controller,decoded.Channel),{status:'error'});assert.equal(decoded.channel.closed,2);
});
test('actual SW script acknowledges only fixed query over a supplied port, without a fetch handler',async()=>{
 const source=await readFile(new URL('../../independent/sw.js',import.meta.url),'utf8'),listeners={},messages=[];
 runInNewContext(source,{self:{addEventListener:(name,fn)=>listeners[name]=fn}});
 assert.equal(listeners.fetch,undefined);
 listeners.message({data:{type:'OTHER'},ports:[{postMessage:r=>messages.push(r)}]});assert.equal(messages.length,0);
 listeners.message({data:{type:'MAP_SW_VERSION_QUERY'},ports:[]});assert.equal(messages.length,0);
 listeners.message({data:{type:'MAP_SW_VERSION_QUERY'},ports:[{postMessage:r=>messages.push(JSON.parse(JSON.stringify(r)))}]});assert.deepEqual(messages,[{type:'MAP_SW_VERSION_ACK',version:expectedSwVersion}]);
});
test('UI rejects a stale controller reply and update completion is not labelled activation success',async()=>{
 const ui=await readFile(new URL('../../independent/InstallStatus.tsx',import.meta.url),'utf8');assert.match(ui,/navigator\.serviceWorker\.controller !== target/);assert.match(ui,/getRegistration\('\/'\)/);assert.match(ui,/await registration\.update\(\)/);assert.match(ui,/업데이트 검사를 요청했습니다/);assert.doesNotMatch(ui,/unregister|caches\.delete|document\.cookie|localStorage/);
});
