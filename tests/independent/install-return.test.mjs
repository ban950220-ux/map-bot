import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {createIndependentWorker} from '../../independent/auth.mjs';

test('actual install page renders a same-origin document return with no framework prefetch module',async()=>{
  assert(process.env.MAP_REVIEW_NODE_MODULES,'Explicit existing dependencies path is required; no install or module discovery');
  const require=createRequire(path.join(path.resolve(process.env.MAP_REVIEW_NODE_MODULES),'../package.json'));
  const ts=require('typescript');
  const React=require('react');
  const {renderToStaticMarkup}=require('react-dom/server');
  const source=await readFile(new URL('../../independent/install-page.tsx',import.meta.url),'utf8');
  const compiled=ts.transpileModule(source,{fileName:'install-page.tsx',reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  assert.deepEqual(compiled.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);
  const compiledModule={exports:{}};
  const imports=[];
  new Function('require','module','exports',compiled.outputText)(name=>{
    imports.push(name);
    assert.equal(name,'react/jsx-runtime','Only the JSX runtime may be imported by the static document page');
    return require(name);
  },compiledModule,compiledModule.exports);
  const html=renderToStaticMarkup(React.createElement(compiledModule.exports.default));
  assert.match(html,/<h1>가까운 한 끼 앱 설치<\/h1>/);
  assert.match(html,/<a href="\/"[^>]*>지도로 돌아가기<\/a>/);
  assert.equal([...html.matchAll(/<a\b/g)].length,1);
  assert.doesNotMatch(html,/<script|onClick|rel="prefetch"|https?:\/\//);
  assert.deepEqual(imports,['react/jsx-runtime']);
});

test('the document return still reaches owner authentication and rejects cross-site requests',async()=>{
  const origin='http://127.0.0.1:12345';
  let appCalls=0,authorityCalls=0;
  const worker=createIndependentWorker({fetch(){appCalls++;throw new Error('Unexpected unauthenticated app access');}});
  const env={MAP_ORIGIN:origin,MAP_AUTH_GENERATION:'1',MAP_AUTHORITY:{idFromName:()=>({}),get:()=>({fetch:async()=>{authorityCalls++;return Response.json({authenticated:false});}})}};
  const sameOrigin=await worker.fetch(new Request(origin+'/',{headers:{'sec-fetch-site':'same-origin'}}),env,{});
  assert.equal(sameOrigin.status,303);
  assert.equal(sameOrigin.headers.get('location'),'/auth/login');
  assert.equal(authorityCalls,1);
  const crossSite=await worker.fetch(new Request(origin+'/',{headers:{'sec-fetch-site':'cross-site'}}),env,{});
  assert.equal(crossSite.status,403);
  assert.equal(await crossSite.text(),'Cross-site request denied');
  assert.equal(authorityCalls,1);
  assert.equal(appCalls,0);
});
