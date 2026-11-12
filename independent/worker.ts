import app from 'vinext/server/fetch-handler';
import { createIndependentWorker } from './auth.mjs';
import { createProviderEnabledApp, withProviderReferrer } from './provider-enabled.mjs';
export default withProviderReferrer(createIndependentWorker(createProviderEnabledApp(app)));

export { OwnerAuthority } from './authority.mjs';
