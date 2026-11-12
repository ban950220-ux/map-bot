# Local MAP correction and evidence reconciliation — 2026-11-12

Status: **LOCAL_VERIFIED** for the test-fixture correction and documentation. This review made no application/runtime change, deployment, production request, real login/logout, remote configuration change, provider call, paid API call, commit, push or merge. Full Android/native-host acceptance remains partial, as specified in `../ANDROID_ACCEPTANCE.md`.

## Findings and resolution

| Finding | Classification | Resolution |
| --- | --- | --- |
| Actual-workerd authority fixture omitted explicit session policy | Confirmed test defect | Import existing `TEST_SESSION_POLICY_JSON` and bind `MAP_SESSION_POLICY` on the synthetic authority. Authentication source is unchanged. |
| Runtime test hardcoded `dist-independent/server` | Validation limitation | Match the existing browser harness: optional `MAP_TEST_OUTPUT_DIRECTORY`, same default. Use the fresh isolated full build, preserving the older provider-check artifact. |
| Android checklist referenced old Sites URL/v20 and blanket NOT RUN | Documentation mismatch | Replace with the current recorded Worker target and separate user confirmations, historical observations, local synthetic results and unverified device features. |
| Git HEAD alone did not identify uncommitted published runtime changes | Evidence linkage gap | Verify raw input hashes, deterministic source transforms, existing transformed source snapshot, preserved build, 85-file package manifest and prior deployment receipts. No new source archive or publication is needed. |
| Complete-device restart, disconnect/recovery, GPS/keyboard and native host coverage | Validation gaps | Add actual local Chromium page close/reopen and offline/recovery regression; rerun available synthetic GPS/keyboard/host-contract cases. Keep physical-device/native invocation gaps explicit. |
| Network-only SW cannot show cached offline maps/search | Intended design | Preserve no-fetch-handler/no-private-cache behavior. Offline navigation fails normally; no offline feature or auth caching added. |

## Actual results (this review)

Evidence root is `../../evidence/local-review-20261112/` from this document, within the existing task root. Detailed invocations, cwd, executable, timestamps, selected build and exit codes are in `*-intent.json` / `*-result.json`; raw logs contain synthetic diagnostics only.

| Check | Result | What it proves |
| --- | --- | --- |
| Fresh isolated independent full build | PASS, 85 server/client files | Current runtime inputs, existing lock/dependencies, original Sites and provider-check output preserved. |
| Actual workerd before policy correction | **FAIL, 0/2** | Same fresh artifact; only build-path selector added. Login 503 instead of 303; all 12 invalid attempts 503 instead of the expected 5×401 + 7×429. `baseline-0.log` preserved. |
| Actual workerd after policy correction | **PASS, 2/2** | Two ingress Workers share authority; dispose/restart retains a session; logout survives another restart and replay gets 401; generation rotation rejects old sessions, stale/rolled-back Workers get 503, new generation session persists; 12 concurrent failures produce exactly 5×401 and 7×429, and restart does not reset the limit. |
| Complete existing independent model/render/contract regression (16 files) | **PASS, 169/169** | Includes auth, consistency, full session-policy integration, renewal/expiry, revocation, schema rollback, public-entry, SW/install and provider-check synthetic contracts. These are not 169 actual-workerd runtime scenarios. |
| Independent actual Chromium + fresh Worker, 5 cases repeated 3, retries 0 | **PASS, 15/15** | Existing auth/CSV/install/back/reload/boundaries plus new page-close/reopen and offline/reconnect test; no private cache. The same browser context remains alive, so this is not an Android/browser process restart. |
| Existing general browser selected regressions | **PASS, 13/13** | GPS granted/denied/timeout/unsupported, keyboard and responsive widths, WebMCP callback shim, network-failure checkpoint recovery. Runs against preserved general `dist`, not the fresh independent build. |
| TypeScript / ESLint | **PASS, exit 0 / 0** | Existing mapped project checks; no dependency installation. |
| Source/build/package linkage | **PASS** | All 146 expected transformed source files match both the preserved deployed-build workspace and fresh local workspace. All 85 package files still match the prior manifest. Original `dist`, `dist-independent` and deployment package are unchanged. |

The first complete-regression attempt was **168 PASS / 1 FAIL** because this review runner omitted `MAP_REVIEW_NODE_MODULES`, explicitly required by `install-return.test.mjs`. Supplying the existing local dependency directory fixed the runner; the test and production source were not relaxed. Both logs remain. This is distinct from the reproduced session-policy fixture defect.

The successful 15-test browser run recorded one native Windows workerd `WSARecv #64` diagnostic during the disconnect/recovery scenario. The same diagnostic exists in preserved pre-review general-browser logs. Recovery assertions, harness error checks and process exits passed. Treat this as an observed local runtime transport diagnostic with a surviving/recovered test, not a zero-error log or evidence of a production defect; no dependency/runtime replacement is made.

No separate ad-hoc runtime probe was run. Earlier probe receipts and earlier general 132/132 / independent 12/12 results remain historical evidence and are not counted as this review's executions. The unchanged full 132-test general suite was not repeated: runtime/UI inputs are byte-identical and this review ran the affected independent suite plus 13 targeted general cases.

## Commands and build selection

The local-only runner is `../../run-local-review-20261112.mjs`. It used the existing Node executable recorded in each intent, scrubbed inherited provider/credential variables, disabled telemetry/banner updates, directed runtime/temp state to the task's D-drive evidence folder, and loaded the two previously preserved network/credential guards. No package installation occurred. Guard events were 0. These guards cover Node APIs; they are not an OS firewall. Workerd runtime tests deny external outbound requests; browser/upstream fixtures intercept provider operations with synthetic data. Real user Chrome/profile was not connected.

Actual command sequence, from the task root (`..` relative to the checkout), was:

```text
node run-local-review-20261112.mjs capture
node run-local-review-20261112.mjs build
node run-local-review-20261112.mjs preserve-build
node run-local-review-20261112.mjs baseline
node run-local-review-20261112.mjs corrected
node run-local-review-20261112.mjs regression
node run-local-review-20261112.mjs regression-v2
node run-local-review-20261112.mjs browser
node run-local-review-20261112.mjs focused
node run-local-review-20261112.mjs static
node verify-local-review-20261112.mjs
```

These invocations write exclusive receipt names and must not overwrite existing evidence if repeated. Use a new isolated evidence directory for a future run. The preserved before/baseline/final runtime fixture snapshots distinguish the one-line build selector from the policy correction.

Underlying existing project executables:

```text
node <isolated-build-helper>                          # stages inputs, then invokes existing vinext CLI build
node --test tests/independent/runtime.test.mjs       # baseline and corrected, identical fresh build
node --test tests/independent/provider-check.test.mjs tests/independent/management-placement.test.mjs tests/independent/ui-polish.test.mjs tests/independent/session-integration.test.mjs tests/independent/entry-auto.test.mjs tests/independent/sw-version.test.mjs tests/independent/sw-navigation.test.mjs tests/independent/navigation-entry.test.mjs tests/independent/login-entry.test.mjs tests/independent/auth-guidance.test.mjs tests/independent/auth.test.mjs tests/independent/consistency.test.mjs tests/independent/install-return.test.mjs tests/independent/provider-off.test.mjs tests/independent/preflight.test.mjs tests/independent/install-readiness.test.mjs
node node_modules/@playwright/test/cli.js test --config independent/playwright.config.mjs --repeat-each=3 --output <evidence>/browser-results
node node_modules/@playwright/test/cli.js test --grep "GPS|WebMCP|keyboard|responsive|browser network failure" --output <evidence>/focused-results
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js . --ignore-pattern dist --ignore-pattern .next
```

The fresh build helper is a preserved copy of `build-functional-validation-20261112.mjs` with only two safety changes: launch the child without a visible window and fail if the dependency junction cannot be made, instead of copying the dependency tree. Neither changes application transform/build output. It invokes the existing `node_modules/vinext/dist/cli.js build` in its isolated stage. The stage and result are then moved to the new evidence directory; all prior output directories remain untouched.

Build transforms are explicit: copy the source allowlist; use `independent/vite.config.ts`; replace `app/chatgpt-auth.ts` with the independent adapter; install the independent SW and install page; apply `appendOwnerControls` to layout; change the four existing owner-login text/URL substitutions in three files. Both provider-off/check build flags are `0`. The verification script recomputes these transforms and compares all 146 input paths, rather than trusting a Git SHA or a stale source archive.

## Source → build → existing deployment

- Checkout base: branch `ai/codex/map-provider-activation-20261111`, HEAD `b83f3be71604d3ff70c08217fd7b29493324d734`; no remote/upstream configured in this checkout. Pre-existing uncommitted runtime/UI changes are retained. HEAD is a base reference, **not** a claim that the deployment equals that commit.
- `source-before.json` hashes the original source/test/docs selection. `source-build-deployment-link.json` contains current runtime input hashes, both transformed-source comparisons, package comparison and hashed original receipts. Final changed-file hashes and preserved-input checks are in `final-audit.json`.
- Existing source snapshot reused: `../../evidence/full-functional-map-jump-20261112/build-workspace`. This is transformed build input, not an exact raw Git archive. Every expected transformed input matches current source; no stale older ZIP is substituted.
- Existing build: `../../evidence/full-functional-map-jump-20261112/full-app-build`. Existing package: `../../functional-map-jump-stage-20261112`, checked against `functional-package-manifest.json`. The only build-to-package changed file is `server/wrangler.json`, produced by the preserved package-preparation script; `full-config-original.json` matches the pre-package config. This review does not execute packaging/deployment again.
- Package/readback receipts: `functional-packaging-result.json`, `deploy-result.json`, `final-state.json` at the preserved evidence locations listed by the linkage JSON. Last recorded version `5042eaa6-78f7-4fd5-bdb8-d58d58c9951a`, deployment `b5a19808-d8d1-49d3-ba55-bd65d3203958`, 100%. This review verifies local receipt/hash linkage, not current remote state or a newly downloaded production binary.
- Fresh local test artifact: `full-app-build`, with `fresh-build-manifest.json`. Generated build IDs can differ; byte identity with the historical deploy artifact is not required or claimed. Both workerd runs and the 15 independent browser executions use this same new artifact.
- `docs/source-provenance.json` keeps its old Sites inspection fields and now explicitly labels their historical scope, pointing here for the independent Worker.

## Remaining acceptance and external state

See `../ANDROID_ACCEPTANCE.md` for minimal nonduplicative methods and expected outcomes. Android result display, 5×15 CSV and final map-button user confirmation remain valid within their scope. Latest complete process termination/relaunch, explicit icon/standalone, device network transition, physical GPS/keyboard and native WebMCP invocation are not promoted to PASS by local tests or a general positive reply. Network-only SW behavior is intentional.

No production deployment/configuration/authentication/data/key/cookie access, provider/paid calls, Git writes or new remote storage occurred. The final process inspection and Git state are recorded separately in `final-state.json`. Any unobserved real-device/host behavior remains a verification limitation, not a silently repaired or invented result.
