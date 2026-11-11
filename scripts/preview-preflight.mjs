import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export async function inspectPreview(root = 'dist-preview') {
  const errors=[];let config;
  try { config=JSON.parse(await readFile(path.join(root,'server/wrangler.json'),'utf8')); }
  catch { return {offlinePackageValid:false,codeErrors:['PREVIEW_PACKAGE_MISSING'],deploymentAttempted:false}; }
  if(config.name!=='map-pwa-preview')errors.push('WRONG_RESOURCE_NAME');
  if(config.main!=='index.js'||!config.no_bundle)errors.push('UNEXPECTED_WORKER_ENTRY');
  if(config.assets?.run_worker_first!==true||config.assets?.binding!=='ASSETS'||config.assets?.directory!=='../client')errors.push('ASSET_AUTH_BOUNDARY');
  if(config.vars?.MAP_PREVIEW_KIND!=='provider-off')errors.push('WRONG_PREVIEW_MODE');
  const allowedVars=new Set(['MAP_PREVIEW_KIND','MAP_AUTH_GENERATION','MAP_ORIGIN']);
  if(Object.keys(config.vars||{}).some(k=>!allowedVars.has(k)))errors.push('UNEXPECTED_RUNTIME_VARIABLE');
  if(config.routes?.length||config.route||config.triggers?.crons?.length||config.d1_databases?.length||config.kv_namespaces?.length||config.r2_buckets?.length)errors.push('UNEXPECTED_RESOURCE_OR_ROUTE');
  if(config.workers_dev!==true||config.observability?.enabled!==false)errors.push('UNEXPECTED_HOSTING_MODE');
  if(config.durable_objects?.bindings?.length!==1||config.durable_objects.bindings[0].name!=='MAP_AUTHORITY'||config.durable_objects.bindings[0].class_name!=='OwnerAuthority')errors.push('AUTHORITY_BINDING');
  if(config.migrations?.length!==1||config.migrations[0].new_sqlite_classes?.[0]!=='OwnerAuthority')errors.push('SQLITE_MIGRATION');
  for(const file of ['server/index.js','client/manifest.webmanifest','client/sw.js','client/icon-192.png','client/icon-512.png','client/icon-maskable-512.png']) {
    try { if(!(await stat(path.join(root,file))).isFile())errors.push('MISSING_FILE:'+file); }catch{errors.push('MISSING_FILE:'+file);}
  }
  return {offlinePackageValid:errors.length===0,codeErrors:errors,resourceName:config.name,authorityClass:'OwnerAuthority',authorityBinding:'MAP_AUTHORITY',providerCallCaps:{naver:0,kakao:0,google:0},deploymentAttempted:false,deploymentAuthorized:false,
    externalGates:['VERIFY_MAP_ACCOUNT_FREE_PLAN','VERIFY_MAP_DEPLOY_API_NETWORK','VERIFY_MAP_WRITE_AUTHORIZATION','PROVISION_HTTPS_ORIGIN_AND_OWNER_AUTH','PROVISION_REMOTE_AUTHORITY','OBTAIN_SPECIFIC_PREVIEW_APPROVAL'],
    note:'No credential values, remote API requests or deployment commands are read/executed by this checker. A valid offline package is not hosting readiness.'};
}
if(process.argv[1] && path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url))) {
  const result=await inspectPreview(process.argv[2]||'dist-preview');console.log(JSON.stringify(result,null,2));process.exitCode=result.offlinePackageValid?2:1;
}
