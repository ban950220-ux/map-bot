import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {inspectPreview} from '../../scripts/preview-preflight.mjs';
test('preflight separates a sound package from pending external authority and rejects wrong resources/secrets',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'map-package-check-'));
  const config={name:'map-pwa-preview',main:'index.js',no_bundle:true,assets:{binding:'ASSETS',run_worker_first:true,directory:'../client'},vars:{MAP_PREVIEW_KIND:'provider-off'},workers_dev:true,observability:{enabled:false},durable_objects:{bindings:[{name:'MAP_AUTHORITY',class_name:'OwnerAuthority'}]},migrations:[{new_sqlite_classes:['OwnerAuthority']}]};
  try{
    await mkdir(path.join(root,'server'));await mkdir(path.join(root,'client'));
    for(const file of ['server/index.js','client/manifest.webmanifest','client/sw.js','client/icon-192.png','client/icon-512.png','client/icon-maskable-512.png'])await writeFile(path.join(root,file),'fixture');
    const save=()=>writeFile(path.join(root,'server/wrangler.json'),JSON.stringify(config));await save();
    const valid=await inspectPreview(root);assert.equal(valid.offlinePackageValid,true);assert.equal(valid.deploymentAuthorized,false);assert.equal(valid.deploymentAttempted,false);assert.ok(valid.externalGates.length);assert.equal(valid.providerCallCaps.naver,0);
    config.name='operating-worker';config.vars.NAVER_MAPS_CLIENT_SECRET='synthetic';config.routes=[{pattern:'example.invalid/*'}];await save();
    const bad=await inspectPreview(root);assert.equal(bad.offlinePackageValid,false);for(const e of ['WRONG_RESOURCE_NAME','UNEXPECTED_RUNTIME_VARIABLE','UNEXPECTED_RESOURCE_OR_ROUTE'])assert.ok(bad.codeErrors.includes(e));
    assert.equal(JSON.stringify(bad).includes('synthetic'),false);
  }finally{await rm(root,{recursive:true,force:true});}
});
