import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { inspectBuilt, inspectTarget, packageProduction, productionConfig } from '../../scripts/package-production.mjs';
import { readSessionPolicy } from '../../independent/session-policy.mjs';

const built = () => ({
  topLevelName: 'map-independent-candidate', name: 'map-independent-candidate', main: 'index.js', no_bundle: true,
  compatibility_date: '2026-05-15', compatibility_flags: ['nodejs_compat'],
  assets: { binding: 'ASSETS', run_worker_first: true, directory: '../client' },
  durable_objects: { bindings: [{ name: 'MAP_AUTHORITY', class_name: 'OwnerAuthority' }] },
  migrations: [{ tag: 'map-owner-v1', new_sqlite_classes: ['OwnerAuthority'] }],
  observability: { enabled: false }, vars: {}, kv_namespaces: [], d1_databases: [], r2_buckets: [], services: [], triggers: {},
});
const target = () => ({
  name: 'synthetic-map', origin: 'https://synthetic-map.example.invalid', authGeneration: '1', previewKind: 'provider-enabled',
  sessionPolicy: { id: 'synthetic-policy-v1', idleMs: 2592000000, absoluteMs: 7776000000, renewEveryMs: 86400000 },
});

test('full-function build receives only the target name, four vars and hosting flags', () => {
  const config = productionConfig(built(), target());
  assert.equal(config.name, 'synthetic-map');
  assert.equal(config.topLevelName, 'synthetic-map');
  assert.deepEqual(Object.keys(config.vars), ['MAP_PREVIEW_KIND', 'MAP_AUTH_GENERATION', 'MAP_ORIGIN', 'MAP_SESSION_POLICY']);
  assert.equal(config.vars.MAP_PREVIEW_KIND, 'provider-enabled');
  assert.equal(config.workers_dev, true);
  assert.equal(config.preview_urls, false);
  assert.equal('account_id' in config, false);
  assert.deepEqual(config.migrations, built().migrations);
  assert.deepEqual(config.durable_objects, built().durable_objects);
  assert.deepEqual(readSessionPolicy(config.vars), target().sessionPolicy);
});

test('the committed production target is valid and keeps the existing origin and session policy', async () => {
  const committed = JSON.parse(await readFile('deploy/production.json', 'utf8'));
  assert.deepEqual(inspectTarget(committed), []);
  assert.equal(committed.name, 'map-pwa-preview');
  assert.equal(new URL(committed.origin).hostname.startsWith(committed.name + '.'), true);
  assert.deepEqual(committed.sessionPolicy, { id: 'map-owner-30d-90d-v1', idleMs: 2592000000, absoluteMs: 7776000000, renewEveryMs: 86400000 });
  assert.equal(JSON.stringify(committed).includes('account'), false);
});

test('provider-off, provider-check and altered builds are refused', () => {
  const check = { ...built(), name: 'map-pwa-preview', vars: { MAP_PREVIEW_KIND: 'provider-rest-check', MAP_AUTH_GENERATION: '1' } };
  assert.deepEqual(inspectBuilt(check), ['NOT_FULL_FUNCTION_BUILD', 'UNEXPECTED_BUILD_VARIABLE']);
  assert.throws(() => productionConfig(check, target()), /NOT_FULL_FUNCTION_BUILD/);
  assert.ok(inspectBuilt({ ...built(), assets: { binding: 'ASSETS', run_worker_first: false, directory: '../client' } }).includes('ASSET_AUTH_BOUNDARY'));
  assert.ok(inspectBuilt({ ...built(), migrations: [{ tag: 'map-owner-v2', new_sqlite_classes: ['OwnerAuthority'] }] }).includes('SQLITE_MIGRATION'));
  assert.ok(inspectBuilt({ ...built(), triggers: { crons: ['* * * * *'] } }).includes('UNEXPECTED_RESOURCE_OR_ROUTE'));
  assert.ok(inspectBuilt({ ...built(), account_id: 'synthetic' }).includes('ACCOUNT_IN_BUILD'));
});

test('invalid targets are refused', () => {
  assert.ok(inspectTarget({ ...target(), origin: 'http://synthetic-map.example.invalid' }).includes('TARGET_ORIGIN'));
  assert.ok(inspectTarget({ ...target(), origin: 'https://synthetic-map.example.invalid/path' }).includes('TARGET_ORIGIN'));
  assert.ok(inspectTarget({ ...target(), previewKind: 'provider-off' }).includes('TARGET_PROFILE'));
  assert.ok(inspectTarget({ ...target(), authGeneration: '0' }).includes('TARGET_AUTH_GENERATION'));
  assert.ok(inspectTarget({ ...target(), sessionPolicy: { ...target().sessionPolicy, renewEveryMs: 1 } }).includes('TARGET_SESSION_POLICY'));
});

test('packaging copies the build, rewrites only wrangler.json and leaves the source build untouched', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'map-production-package-'));
  try {
    const source = path.join(root, 'in'), output = path.join(root, 'out'), targetFile = path.join(root, 'target.json');
    await mkdir(path.join(source, 'server'), { recursive: true }); await mkdir(path.join(source, 'client'));
    for (const file of ['server/index.js', 'client/manifest.webmanifest', 'client/sw.js', 'client/icon-192.png', 'client/icon-512.png', 'client/icon-maskable-512.png']) await writeFile(path.join(source, file), 'fixture:' + file);
    const original = JSON.stringify(built());
    await writeFile(path.join(source, 'server/wrangler.json'), original);
    await writeFile(targetFile, JSON.stringify(target()));
    const result = await packageProduction({ source, output, targetFile });
    assert.equal(result.deploymentAttempted, false);
    assert.equal(await readFile(path.join(source, 'server/wrangler.json'), 'utf8'), original);
    assert.equal(await readFile(path.join(output, 'server/index.js'), 'utf8'), 'fixture:server/index.js');
    assert.equal(JSON.parse(await readFile(path.join(output, 'server/wrangler.json'), 'utf8')).name, 'synthetic-map');
    await rm(path.join(source, 'client/sw.js'));
    await assert.rejects(packageProduction({ source, output, targetFile }));
  } finally { await rm(root, { recursive: true, force: true }); }
});
