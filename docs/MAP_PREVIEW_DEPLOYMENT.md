# MAP 독립 배포 진단과 최소 무료 미리보기

기준 후보: 공개 보관 SHA `7fde05c85cf8b90ba072c7b87d64ba1e01639209`, 원본 `01890dd6021052f28f662bcc96b57aa5391d11d2`와 같은 tree. 새 작업은 `ai/codex/map-preview-preflight-20261106`에서 분리하며 보관 ref와 원본 worktree를 덮어쓰지 않는다.

## 왜 아직 독립 배포되지 않았는가

이 작업 기록에서 **MAP 원격 deploy/versions upload는 한 번도 시도하지 않았다.** GitHub 보관과 Miniflare/Chromium 검증은 실제 HTTPS 호스팅 배포가 아니다. Cloudflare가 MAP 배포를 거절했다거나 코드의 CPU/시작 시간 때문에 배포가 실패했다는 증거도 없다.

| 구분 | 확인된 상태 | 실제 조치 상태 |
| --- | --- | --- |
| 호스트/계정 | MAP용 대상 계정·Workers Free 여부·workers.dev 주소 미확정 | 생성/배포 미시도 |
| 쓰기 권한 | MAP 환경에는 준비된 Cloudflare write binding이 보고되지 않음. 별도 환경의 OAuth는 user:read/account:read/offline_access뿐이라는 확인을 받음 | 자격증명 열람·복사·확대 미실행 |
| 네트워크 | MAP executor의 enforced allowlist에 api.cloudflare.com 없음. 실제 workers.dev QA 대상도 미등록 | 정책 변경·실패 경로 재시도 없음 |
| 소유자 인증 | MAP_ORIGIN, 새 owner hash/salt, generation과 원격 MAP_AUTHORITY가 필요 | 실값 생성/기존 Sites 비밀값 전송 없음 |
| 지도 제공자 | 실제 키·독립 도메인 등록·무료 한도와 호출 budget 승인이 필요 | 실제 Kakao/NAVER/Google 호출 0건 |
| 승인 | 현재는 로컬 개발과 준비 권한. 새 Worker/DO 생성·쓰기 OAuth 추가·배포는 특정 승인이 없음 | 해당 단계만 대기 |
| 코드 | 기존 후보는 키를 비워 지도 호출을 막지만, 미리보기 빌드 자체에서 provider 0건을 강제하지 않음 | 이번 별도 미리보기 entry로 개선 |

PORTFLOW의 로그인이나 계정 조회 성공은 MAP의 쓰기 승인·배포 성공이 아니다. Subscription 조회에는 Billing Read가 필요해 현재 Free 여부를 자동 검증할 수 없다는 교차 확인을 받았다. 필요한 검증을 위해서라는 이유만으로 권한을 추가하지 않는다. 사용자가 대시보드에서 대상 계정의 Workers Free 상태를 확인하는 경로를 먼저 쓸 수 있다.

## 실제로 준비한 별도 패키지

`build-preview`는 별도 `preview-worker.ts`를 선택해 `dist-preview/`를 만든다. 기존 `dist-independent/`는 잠시 보관했다가 복원하며, Sites `dist/`는 기존 build script의 digest 검사로 보존한다. 기존 일반 Worker entry와 provider 구현은 유지한다. Windows 수정과 중복되지 않도록 `scripts/build-independent.mjs`, `tests/independent/runtime.test.mjs`는 변경하지 않았다.

새 preview entry는 owner auth 이후 모든 `/api/*`를 차단한다. `/api/status`는 connected=false, placesConnected=false, 빈 mapClientId를 반환한다. 지도 API들은 403 PROVIDERS_DISABLED이며 실제 handler에 위임하지 않는다. provider key가 잘못 설정돼 있어도 이 빌드에는 live 활성화 flag가 없다. 브라우저 문서는 CSP로 외부 script/connect를 막는다. 로그인·로그아웃·설치 안내·manifest/icon/SW는 검증할 수 있지만, 실제 장소 검색·지도·길찾기는 이 미리보기에서 제공하지 않는다.

```sh
python scripts/dev.py build
python scripts/dev.py build-independent
python scripts/dev.py build-preview
python scripts/dev.py test-preview
MAP_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium python scripts/dev.py test-preview-browser
python scripts/dev.py preflight-preview
```

`preflight-preview`는 로컬 config/entry/assets/binding/금지 변수·route·자원만 검사한다. 패키지가 정상이지만 외부 검증이 남으면 종료 코드 2를 반환한다. 이는 원격 인증 거절이 아니다. offlinePackageValid=true와 deploymentAuthorized=false를 분리하며, 실제 token·계정·호스팅 API를 읽거나 호출하지 않는다.

## 승인 후 실행할 최소 계획 — 지금 실행하지 않음

- 대상은 **확인된 Workers Free 계정**의 새 Worker `map-pwa-preview` 하나, 그 Worker의 SQLite-backed `OwnerAuthority` class/namespace 하나, `MAP_AUTHORITY` binding 하나다. 객체 이름은 namespace 내부 `map-owner-v1`. 기존 이름 충돌 여부를 먼저 읽기 전용으로 확인하며 충돌 시 덮어쓰거나 대체 자원을 임의로 만들지 않는다.
- Workers Static Assets는 ASSETS binding과 run_worker_first=true로 함께 올린다. KV/D1/R2, cron, custom domain/DNS route, Git 자동 배포는 사용하지 않는다. 실제 HTTPS 주소는 선택된 계정의 workers.dev에서 반환된 정확한 URL만 사용한다. 현재 주소를 추측하지 않는다.
- 일시적인 MAP 작업 승인에 필요한 OAuth 추가 scope 후보는 `workers_scripts:write`다. 계정의 기존 Workers/DO에도 영향을 줄 수 있는 쓰기 범위이므로 사용자 작업별 승인이 필요하다. REST token 이름은 Workers Scripts Write이며, 현재 granular role 문서는 새 Worker 생성에 선택 계정의 Workers product Admin, 생성된 Worker의 이후 배포에는 해당 Worker Editor를 설명한다. 소유자가 초기 자원을 직접 준비하면 이후 한 Worker 범위 Editor로 좁힐 수 있다. DO에는 별도 role이 없고 구현 Worker의 권한을 따른다. 이 문서는 token/OAuth를 생성하거나 권한 변경을 실행하지 않는다.
- Account/User Read는 계정 선택에만 필요하다. Zone/DNS/Workers Routes, KV/D1/R2 쓰기, 광범위 Cloudflare 전체 권한은 이 계획에 필요 없다. Billing Read는 현재 계획 확인에 없는 권한이며 임의로 추가하지 않는다.
- 새 소유자 인증 hash/salt와 MAP_ORIGIN을 승인된 secret/runtime 설정 경로로만 준비한다. 원래 Sites 비밀값이나 실제 지도 키를 복사하지 않는다. 실제 권한과 구체적 생성 승인이 준비된 후에만, 로컬 사전 검사에 통과한 `dist-preview/server/wrangler.json`를 명시한 배포를 수행한다. 이 문서의 명령은 승인 전 실행 계획이며 실제 deploy 명령을 이번 작업에서 실행하지 않았다.
- 제공자 상한은 NAVER 0, Kakao 0, Google 0건으로 코드에서 강제한다. 최초 원격 QA는 수동 요청 100건 이내를 계획 상한으로 삼되, 외부 방문 트래픽까지 100건으로 제한하는 코드가 구현된 것은 아니다. 실제 지도 단계는 별도 무료 한도·공유 계정 quota·전역 budget 승인과 검증 뒤 진행한다. 기존 경로 동시성 4는 총 호출 4라는 뜻이 아니다.
- Workers Free/SQLite DO는 일별 무료 한도 초과 시 해당 동작이 실패하며 자동 유료 전환을 하지 않는 조건으로만 검토한다. 계정이 Paid이거나 요금 상태를 확인하지 못하면 $0를 보장하지 않고 배포를 보류한다. 무료 quota는 같은 계정의 다른 앱과 공유될 수 있다.

가장 작은 사용자 결정은 **“어느 확인된 Free 계정에서, 새 map-pwa-preview와 그 SQLite 인증 자원에 한해 쓰기/생성을 허용하고, 지도 0건의 로그인·PWA 설치용 미리보기를 만들 것인가”**다. 실제 지도 키/운영 Sites 이전/유료 전환까지 묶어 승인받는 요청이 아니다.

## Free 실행 적합성: 입증된 차단과 미검증 위험 구분

PBKDF2-SHA256 100,000회는 그대로이며 SQLite DO 안에서 실행한다. Node 24.22.1/OpenSSL의 synthetic 10회 측정 중앙값 wall 16.8ms, process CPU 16.85ms, 최대 CPU 23.59ms였다. 이는 workerd나 Cloudflare 과금 CPU 측정이 아니다. 공식 문서의 SQLite DO 기본 요청 CPU 30초와 외부 Workers Free 요청 CPU 10ms를 구분해야 한다. 이 수치만으로 “해시가 무료 플랜에서 실패한다”거나 “무료 플랜을 통과했다”고 판정하지 않는다.

바깥 Vinext/React SSR Worker의 CPU와 global startup 1초 적합성은 원격 미검증이다. 로컬 Miniflare ready 시간이나 HTTP wall time을 remote startup CPU로 대체하지 않는다. preview JS 61모듈 합계 1,163,465 bytes이며 문서상 uncompressed 64MiB보다 작지만 실제 upload 수락·startup·요청 CPU 통과를 보증하지 않는다. 승인 후 provider-off 상태에서 비밀/위치정보를 제외한 CPU·startup·에러 결과를 확인해야 한다. 해시 약화, 인증 제거, Paid 업그레이드는 해결책으로 적용하지 않았다.

근거(2026-11-06 조회): [Workers 권한](https://developers.cloudflare.com/workers/authorization/), [DO 권한](https://developers.cloudflare.com/workers/authorization/durable-objects/), [Assets upload 권한](https://developers.cloudflare.com/api/go/resources/workers/subresources/scripts/subresources/assets/subresources/upload/methods/create/), [Workers 제한](https://developers.cloudflare.com/workers/platform/limits/), [DO 제한](https://developers.cloudflare.com/durable-objects/platform/limits/), [DO Free 가격/실패 동작](https://developers.cloudflare.com/durable-objects/platform/pricing/).
