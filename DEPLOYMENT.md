# Deployment and recovery

Development source, operating source and state are different version boundaries. See `docs/source-provenance.json`.

## Independent Worker deployment from GitHub Actions

The current app is the independent Cloudflare Worker `map-pwa-preview`. `.github/workflows/deploy.yml` deploys it without a local PC.

- Trigger: manual `workflow_dispatch` only, and the Worker name must be typed as confirmation. Push, pull request and merge never deploy. GitHub only offers the manual trigger when the workflow file is on the repository's default branch.
- Steps: install, typecheck, lint, `npm run build:independent`, `tests/independent/*.test.mjs`, `npm run package:production`, `wrangler deploy --config dist-production/server/wrangler.json`, then an anonymous boundary check (`/` and `/install` 303, `/api/status` 401, manifest, service worker and icon 200).
- `scripts/package-production.mjs` accepts only the ordinary full-function build and applies the non-secret target in `deploy/production.json` (Worker name, origin, auth generation, session policy). It refuses provider-off and provider-check builds. Changing `deploy/production.json` changes the production identity or session policy and needs its own approval.
- Required GitHub secrets, in the `production` environment: `CLOUDFLARE_API_TOKEN` (Workers edit permission for this account only) and `CLOUDFLARE_ACCOUNT_ID`. The owner enters them in GitHub; they are never written to the repository or to a chat.
- The five Worker secrets (`KAKAO_REST_API_KEY`, `NAVER_MAPS_CLIENT_ID`, `NAVER_MAPS_CLIENT_SECRET`, `MAP_OWNER_SALT`, `MAP_OWNER_PASSWORD_HASH`) stay in Cloudflare and are not part of this workflow. A deploy keeps them.
- CI uses the locked Wrangler (`4.93.1`). Earlier manual deployments used `4.149.0`. The packaged config equals the deployed one except `account_id` (now from the environment) and a `legacy_env` flag emitted by the locked toolchain.
- Rollback: Cloudflare dashboard, Worker `map-pwa-preview`, Deployments, roll back to the previous version. Record the commit SHA and the version ID from the workflow summary together.
- The installed Android app must still be checked separately after a deployment that changes the UI.

- GitHub source baseline: `f3264382d0ef8cf5be2759b1f16bccc3aabff1eb`. Recovery ref: `checkpoint/ai-source-20261105`.
- Inspected Sites version: `24`; saved version ID `appgprj_6aa13e471abc819193188a4999e314f6~appgver_e323f67465dc8191a3fa27e63f2fde2a`; source SHA `5431a5778ad698d8cdb6d709a5c717419b3a8e1a`. `None` means unverified/not a Sites project, not a match.
- Existing CI performs checks/builds; no deploy, merge, operating migration, scheduled send or secret writes are added by this task. Third-party hosting hooks were not exhaustively observable.
- Before an approved release: confirm exact source SHA, green final-head checks, current schema compatibility, owner isolation, backup and target bindings. Save the release SHA and returned operating version/deployment IDs together.
- Recover code via a reviewed revert PR or the preserved checkpoint in a new branch. For Sites rollback, choose the exact previously deployed saved version; do not infer version IDs from commit SHAs. Obtain separate deployment approval.
- Data rollback is separate. Never restore over production merely to test a backup. Use a new empty isolated target and verify schema, row counts, row hashes, Decimal strings, owner identity and model assumptions first.
- Do not copy production environment values into tests. Configure names from `.env.example` with synthetic values; live credentials require explicit authorization.

Account Bot: cron/cutover/claim/outbox/UNKNOWN no-resend invariants remain intact. PORTFLOW: leave the current Daily Buy schedule running unchanged; independent target has no scheduler until an approved cutover avoids duplicate accrual. MAP: a GitHub merge does not publish Sites.
