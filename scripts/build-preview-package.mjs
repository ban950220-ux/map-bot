import './sites-env.mjs';
import { rename, rm, mkdtemp, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
const root=process.cwd();
const temporary=await mkdtemp(path.join(root,'.sites-runtime','preview-build-'));
const backup=path.join(temporary,'independent');
let preserved=false;
try {
  try { await access('dist-independent');await rename('dist-independent',backup);preserved=true; }
  catch(error) { if(error.code!=='ENOENT')throw error; }
  const result=spawnSync(process.execPath,['scripts/build-independent.mjs'],{stdio:'inherit',env:{...process.env,MAP_BUILD_PROVIDER_OFF:'1'}});
  if(result.status!==0)throw new Error('Provider-off build failed');
  await rm('dist-preview',{recursive:true,force:true});await rename('dist-independent','dist-preview');
} finally {
  if(preserved){await rm('dist-independent',{recursive:true,force:true});await rename(backup,'dist-independent');}
  await rm(temporary,{recursive:true,force:true});
}
console.log('Provider-off output: dist-preview; ordinary dist-independent preserved. No deployment was attempted.');
