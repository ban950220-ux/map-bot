import app from 'vinext/server/fetch-handler';
import {createIndependentWorker} from './auth.mjs';
import {createProviderCheckApp} from './provider-check.mjs';
export default createIndependentWorker(createProviderCheckApp(app));
export {OwnerAuthority} from './authority.mjs';
