// Turn the ordinary full-function independent build into the package for the
// existing production Worker. Offline only: reads no credentials and never
// contacts Cloudflare. The account id and API token are supplied to Wrangler
// through the environment at deploy time and are not written into the package.
import { cp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validPolicy } from '../independent/session-policy.mjs';

const requiredFiles = ['server/index.js', 'client/manifest.webmanifest', 'client/sw.js', 'client/icon-192.png', 'client/icon-512.png', 'client/icon-maskable-512.png'];
const varNames = ['MAP_PREVIEW_KIND', 'MAP_AUTH_GENERATION', 'MAP_ORIGIN', 'MAP_SESSION_POLICY'];

export function inspectTarget(target) {
  const errors = [];
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(target?.name || '')) errors.push('TARGET_NAME');
  let origin;
  try { origin = new URL(target.origin); } catch { /* reported below */ }
  if (!origin || origin.protocol !== 'https:' || origin.origin !== target.origin) errors.push('TARGET_ORIGIN');
  if (!/^[1-9]\d*$/.test(target?.authGeneration || '')) errors.push('TARGET_AUTH_GENERATION');
  if (target?.previewKind !== 'provider-enabled') errors.push('TARGET_PROFILE');
  if (!validPolicy(target?.sessionPolicy)) errors.push('TARGET_SESSION_POLICY');
  return errors;
}

// Only the ordinary build is accepted. Provider-off and provider-check builds
// already carry a Worker name and vars and must never be promoted from here.
export function inspectBuilt(built) {
  const errors = [];
  if (built?.name !== 'map-independent-candidate') errors.push('NOT_FULL_FUNCTION_BUILD');
  if (Object.keys(built?.vars || {}).length) errors.push('UNEXPECTED_BUILD_VARIABLE');
  if (built?.main !== 'index.js' || built?.no_bundle !== true) errors.push('UNEXPECTED_WORKER_ENTRY');
  if (built?.assets?.binding !== 'ASSETS' || built?.assets?.run_worker_first !== true || built?.assets?.directory !== '../client') errors.push('ASSET_AUTH_BOUNDARY');
  const bindings = built?.durable_objects?.bindings;
  if (bindings?.length !== 1 || bindings[0].name !== 'MAP_AUTHORITY' || bindings[0].class_name !== 'OwnerAuthority') errors.push('AUTHORITY_BINDING');
  const migrations = built?.migrations;
  if (migrations?.length !== 1 || migrations[0].tag !== 'map-owner-v1' || migrations[0].new_sqlite_classes?.length !== 1 || migrations[0].new_sqlite_classes[0] !== 'OwnerAuthority') errors.push('SQLITE_MIGRATION');
  if (built?.routes?.length || built?.route || built?.triggers?.crons?.length || built?.d1_databases?.length || built?.kv_namespaces?.length || built?.r2_buckets?.length || built?.services?.length) errors.push('UNEXPECTED_RESOURCE_OR_ROUTE');
  if (built?.observability?.enabled !== false) errors.push('UNEXPECTED_OBSERVABILITY');
  if ('account_id' in (built || {})) errors.push('ACCOUNT_IN_BUILD');
  return errors;
}

export function productionConfig(built, target) {
  const errors = [...inspectTarget(target), ...inspectBuilt(built)];
  if (errors.length) throw new Error('Production package refused: ' + errors.join(', '));
  return {
    ...built,
    topLevelName: target.name,
    name: target.name,
    vars: {
      MAP_PREVIEW_KIND: target.previewKind,
      MAP_AUTH_GENERATION: target.authGeneration,
      MAP_ORIGIN: target.origin,
      MAP_SESSION_POLICY: JSON.stringify(target.sessionPolicy),
    },
    workers_dev: true,
    preview_urls: false,
  };
}

export async function packageProduction({ source = 'dist-independent', output = 'dist-production', targetFile = 'deploy/production.json' } = {}) {
  const target = JSON.parse(await readFile(targetFile, 'utf8'));
  const built = JSON.parse(await readFile(path.join(source, 'server/wrangler.json'), 'utf8'));
  const config = productionConfig(built, target);
  for (const file of requiredFiles) {
    if (!(await stat(path.join(source, file))).isFile()) throw new Error('Production package refused: MISSING_FILE:' + file);
  }
  await rm(output, { recursive: true, force: true });
  await cp(path.join(source, 'client'), path.join(output, 'client'), { recursive: true });
  await cp(path.join(source, 'server'), path.join(output, 'server'), { recursive: true });
  await writeFile(path.join(output, 'server/wrangler.json'), JSON.stringify(config, null, 2));
  return { output, name: config.name, origin: target.origin, vars: Object.keys(config.vars), config: path.join(output, 'server/wrangler.json'), deploymentAttempted: false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const result = await packageProduction();
  if (result.vars.join() !== varNames.join()) throw new Error('Production package refused: UNEXPECTED_RUNTIME_VARIABLE');
  console.log(JSON.stringify(result, null, 2));
}
