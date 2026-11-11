import {spawnSync} from 'node:child_process';
process.env.MAP_BUILD_PROVIDER_CHECK='1';
process.env.MAP_BUILD_PROVIDER_OFF='0';
const result=spawnSync(process.execPath,['scripts/build-independent.mjs'],{stdio:'inherit',env:process.env});
process.exit(result.status??1);
