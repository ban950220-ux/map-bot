# MAP bounded provider connection candidate

Baseline: source 7c3b2270bee4003362313d6c39d7cf5fe2b93817; same Worker map-pwa-preview. Authentication, policy 30d/90d/1d, namespace, generation, entry and SW are preserved.

P0 PASS requires saved NAVER domain readback and unchanged prior allowed URL.
P1 requires direct official Secret entry by user and names-only version readback. Pending input is not activation.
P2 requires local model tests, auth/security regression, type/lint, guarded build, exact built Worker mock HTTP, source/package absence of credentials. Real providers remain untested.
P3 requires current Free/remaining quota, exact target/current version, rollback code and preserved auth/config. No execution if cost cannot be established as zero.
P4 is exactly one operator-confirmed owner-authenticated POST; at most one Kakao keyword, one NAVER geocode, one NAVER directions request; no retries, redirects, pagination, Google, user location, SDK, other search. Record safe status/class only. Stop on failure/uncertainty; do not resubmit. Per invocation bound is not a distributed daily or single-use limiter. Never expose endpoint as a general quota enforcement mechanism.
P5 distinguishes configured names, REST health, actual map rendering and Android. Successful REST does not verify SDK/Google/phone/install/login persistence. Normal search remains blocked in this check profile.

No test transport or synthetic session bridge goes into deployment. Browser cookie/password/DO values are not inspected. Old auth snapshots are never restored. Provider requests occur only on the explicit check POST, never GET/bootstrap. Existing auth verification may initialize its already existing metadata under its original conditions.
