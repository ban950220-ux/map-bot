import app from 'vinext/server/fetch-handler';
import { createIndependentWorker } from './auth.mjs';
import { createProviderOffApp } from './provider-off.mjs';
export default createIndependentWorker(createProviderOffApp(app));
export { OwnerAuthority } from './authority.mjs';
