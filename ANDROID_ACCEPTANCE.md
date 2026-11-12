# Android / installed MAP acceptance

Status (2026-11-12 KST): **PWA_UPDATE_PENDING — existing Android app/core behavior user-confirmed; newly deployed input UI awaiting device confirmation**.

## Current target and evidence boundary

Current target is the existing owner-only Worker, https://map-pwa-preview.ban950220.workers.dev. Current published version is `4cea5cec-74a8-41d2-8a2b-1f2d433ef322`, deployment `c5a03d7b-7eff-4ee6-abe3-87557cf1148f` at 100%, published 2026-11-12 19:34:21 KST. Authentication remains the existing MAP owner password flow. Chrome login before/after publication and sanitized binding/runtime equality passed. The earlier Sites URL/version 20 and ChatGPT checklist remain historical.

사용자가 기존 앱을 완전히 닫고 아이콘으로 다시 연 뒤 아이콘·주소창 없는 실행·로그인 유지·기본 화면 네 항목을 모두 정상이라고 직접 확인했습니다. 지도·경로·CSV도 모두 정상이라고 확인했습니다. 이 답변은 이번 입력 UI 배포 전에 받은 기존 앱 확인이며 새 서울역 예시/빈 장소 입력란의 기기 반영 확인은 별개로 남습니다. 재설치·데이터 삭제·검색/GPS/CSV 반복은 필요하지 않습니다.

Evidence indexes: `docs/INPUT_UI_20261112.md` (latest local input UI and user GPS/keyboard confirmations), `docs/LOCAL_REVIEW_20261112.md` (preceding review). Preserved task-root receipts: `evidence/full-functional-map-jump-live-20261112/final-state.json`, `MAP_FULL_FUNCTIONAL_VALIDATION_20261112.md`. User statements are scoped evidence, not an instrumented device session.

## What is and is not verified

| Item | Status | Evidence / limit |
| --- | --- | --- |
| Existing Worker publication, anonymous auth boundaries, manifest/icons/SW | PASS, historical desktop/web observation | Preserved final deployment/readback and prior public-resource checks; no new production request in this review. |
| Android map/route results and CSV | PASS_USER_CONFIRMED | Direct questionnaire reply: `지도·경로·CSV 모두 정상`. Confirmation preceded the new input UI publication. Existing CSV attachment remains separate evidence. |
| Actual CSV download | PASS_USER_ATTACHMENT | 5 data rows, 15 columns, all 5 with routes. Content is not copied into source or evidence. |
| Final map-button correction | PASS_USER_CONFIRMED | User said `잘작동해` after the scroll/focus correction. Desktop final-version evidence also records correct selection, mapTop 80 and 22 loaded tiles. |
| Earlier re-entry / about one-hour login retention | HISTORICAL_ONLY | Earlier retention is mentioned in the preserved report. Exact device/version and complete-process-termination steps are not established by that record. This is not latest-version cold-start proof. |
| Existing icon, address-bar-free standalone and initial screen | PASS_USER_CONFIRMED | Explicit four-item reply: `네 항목 모두 정상`. Existing app was reopened from its icon; native installation metadata and exact device versions were not instrumented. |
| Instructed app close, icon relaunch and retained login | PASS_USER_CONFIRMED | Included in `네 항목 모두 정상`. The user confirmed the requested close/reopen flow; no OS force-stop/process trace was captured. |
| Newly deployed 서울역 example and empty place input | DEVICE_CONFIRMATION_PENDING | Production Chrome PASS after deployment; earlier device replies do not identify this new version. Saved previous search may restore its values by design. |
| Network disconnect and recovery | LOCAL_CHROMIUM_PASS / DEVICE_NOT_RUN | New synthetic test confirms failed offline navigation, reconnect, retained synthetic login, successful mock search and empty Cache Storage. |
| Physical GPS permitted success path | PASS_USER_CONFIRMED | 2026-11-12 18:45:58 KST (09:45:58 UTC): `위치검증잘돼`. Current-location setting succeeded on the user device; denial/timeout/unsupported and other device branches are not certified. |
| Android keyboard obscuring/clipping | PASS_USER_CONFIRMED, LIMITED | 2026-11-12 18:54:12 KST (09:54:12 UTC): `그런건없어` in reply to whether keyboard input obscures/clips the screen. This does not certify every safe-area/back/navigation or device combination. |
| Native WebMCP discovery → invocation | NOT_RUN_ON_SUPPORTED_HOST | No dedicated native invocation tool is available in this review. Executed shim callbacks are contract tests only; historical Sites discovery is not current Worker invocation. |

## Minimal remaining device checks (not repeated successful checks)

1. Only the newly deployed input UI needs ordinary device update observation: reopen the existing app, confirm the 서울역 origin example and initially blank place input. A restored saved search is expected to retain its saved values; do not erase it just for this check. Do not repeat icon/login/search/map/CSV/GPS/keyboard checks already confirmed.
2. Device network disconnect/recovery remains optional and not run; local synthetic Chromium coverage passes. Any separately agreed device check must not trigger a provider search.
3. GPS denial/timeout/unsupported and unreported safe-area/back-navigation details remain outside the confirmed success path. Do not reset permissions or request exact coordinates.
4. Native WebMCP invocation requires a supporting host; current shim contracts are not native E2E evidence. Production/provider invocation is not authorized by this checklist.

## Intended PWA behavior

The service worker intentionally has no fetch handler or private response cache. Offline navigation can fail with the browser's normal network error; this is not a PWA installation defect. No offline maps/search, authentication caching, uninstall or storage reset is added. Existing icon/standalone/close-reopen/login/core behavior is user-confirmed. New input UI update observation, optional device network recovery, remaining GPS error branches, unreported navigation details and native-host results remain separate; do not claim one blanket Android PASS.
