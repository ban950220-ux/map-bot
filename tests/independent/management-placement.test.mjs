import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {appendOwnerControls} from '../../independent/layout-transform.mjs';
import {mapConnectionPresentation} from '../../lib/map-connection-status.ts';

test('actual root layout puts management after all main feature children exactly once',async()=>{const input=await readFile(new URL('../../app/layout.tsx',import.meta.url),'utf8'),out=appendOwnerControls(input);assert(out.includes('{children}<OwnerControls/></body>'));assert.equal(out.split('<OwnerControls/>').length,2);assert.equal(out.includes('<OwnerControls/>{children}'),false);assert(input.includes('{children}</body>'));});
test('layout shape changes fail rather than silently dropping or duplicating management',()=>{for(const s of ['<body/>','{children}</body>{children}</body>',"import OwnerControls from './existing';{children}</body>"])assert.throws(()=>appendOwnerControls(s),/SLOT_MISMATCH/);});
test('provider-off is classified independently of missing key flags',()=>{for(const connected of [false,true])for(const placesConnected of [false,true]){const r=mapConnectionPresentation({connected,placesConnected,mapClientId:'',previewMode:'provider-off'});assert.match(r.label,/꺼진 시험 버전/);assert.match(r.help,/호출을 차단/);assert.doesNotMatch(r.help,/키.*오류|401|403/);}});
test('configured flags never claim a successful provider response',()=>{const r=mapConnectionPresentation({connected:true,placesConnected:true,mapClientId:'public-fixture'});assert.equal(r.label,'API 설정 확인됨');assert.match(r.help,/응답은 검색할 때 확인/);});
test('missing settings and transport failures remain distinct and do not expose credential values',()=>{assert.equal(mapConnectionPresentation(undefined,true).label,'연결 확인 실패');assert.equal(mapConnectionPresentation(undefined,false).label,'연결 확인 중');const r=mapConnectionPresentation({connected:false,placesConnected:false,mapClientId:''});assert.match(r.help,/카카오.*NAVER/);assert.match(r.help,/아직 확인되지/);});

test('saved-route view distinguishes the provider-off profile without claiming credential validity',async()=>{const source=await readFile(new URL('../../components/LegacyRoutes.tsx',import.meta.url),'utf8');assert.match(source,/setProviderOff\(data.previewMode === "provider-off"\)/);assert.match(source,/지도 기능이 꺼진 시험 버전/);assert.doesNotMatch(source,/인증정보 자동 연결됨|한 번 연결하면 계속/);});

test('force-mounted nearby content is hidden only while its outer feature tab is inactive',async()=>{const page=await readFile(new URL('../../app/page.tsx',import.meta.url),'utf8'),css=await readFile(new URL('../../app/lovable-map.css',import.meta.url),'utf8');assert.match(page,/<TabsContent value="nearby" forceMount>/);assert.match(css,/\.lovable-map-ui\s*>\s*\[role="tabpanel"\]\[data-state="inactive"\]\s*\{\s*display:\s*none;\s*\}/);});
