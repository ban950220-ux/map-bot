import vinext from 'vinext';
import { defineConfig } from 'vite';
export default defineConfig(async () => {
  process.env.CLOUDFLARE_CF_FETCH_ENABLED ??= 'false';
  process.env.WRANGLER_SEND_METRICS ??= 'false';
  const providerOff = process.env.MAP_BUILD_PROVIDER_OFF === '1';
  const { cloudflare } = await import('@cloudflare/vite-plugin');
  return { plugins: [vinext(), cloudflare({
    viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] }, inspectorPort: false,
    config: { name: providerOff ? 'map-pwa-preview' : 'map-independent-candidate', main: providerOff ? './independent/preview-worker.ts' : './independent/worker.ts', compatibility_date: '2026-05-15', compatibility_flags: ['nodejs_compat'],
      observability: { enabled: false },
      ...(providerOff ? { workers_dev: true, preview_urls: false, vars: { MAP_PREVIEW_KIND: 'provider-off', MAP_AUTH_GENERATION: '1' } } : {}),
      assets: { binding: 'ASSETS', run_worker_first: true },
      durable_objects: { bindings: [{ name: 'MAP_AUTHORITY', class_name: 'OwnerAuthority' }] },
      // Prospective candidate metadata; never deployed by local build/tests.
      migrations: [{ tag: 'map-owner-v1', new_sqlite_classes: ['OwnerAuthority'] }],
    },
  })] };
});
