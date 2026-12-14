<!--
LEEWAY HEADER — DO NOT REMOVE
DISCOVERY_PIPELINE: Voice → Intent → Location → Vertical → Ranking → Render
REGION: LEEWAY.DEVICE_BRIDGE.QUALIFICATION
TAG: LEEWAY.DEVICE_BRIDGE.PR144.GOVERNANCE.EVIDENCE
5WH:
WHAT = Preserve actual source repair, contrary evidence and CI for PR 144.
WHY = Address missing scope-specific engineering record without claiming production qualification.
WHO = Device Bridge maintainers; ChatGPT outside support, not independent Veritas.
WHERE = docs/qualification/DEVICE-BRIDGE-PR144-FORMULA-GOVERNANCE-20261214.md
WHEN = 2026-12-14.
HOW = Exact GitHub revision, original review, source diff and workflow job readback.
LICENSE: Existing repository terms remain unchanged.
-->

# Device Bridge PR #144 — Formula governance source qualification

Mission: [Engineering #14](https://github.com/4citeB4U/LeeWay-Engineering/issues/14), Creator's 33-repository scope. [PR #144](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/pull/144), existing branch `engineering/formula-law-f3da1e6d`.

Original revision: `359d33a3b8e4ecc653cdc478c76d8efb6877b3cf`. Tested source revision: `8720ea25a1be0e357029dc9ab497adba585cd323`. Repair preserves the original pinned Memory Authority SHA-256 `f4910b2bdfedad7be0a3e4bcdac7b3fb468f419368e4a4fa3a11fa25049f0e9a` and Git blob `7e0dc56b67afa15ce053bad856c99083ad852aea`. The new verifier blob is `d14e954b5af7dd6a8b6c3921d405440018215770`; CI workflow blob `0ec47fdc54c3e7846beb9071b52f509ceddcbf45`. Regression commit `84ad17921a68be595097745a9ddc687637934bc6`.

## Expected and observed

Original P2 review 4714711634 demonstrated that marker-only content could pass; P1 review 4714711636 identified missing engineering evidence. The original verifier only checked delimiter placement and Formula identity, except for whole-file memory pin. Reuse the previously CI-qualified complete-block verifier from Receipt Authority PR #7 at `de546320126dd79321b54dad190134172bbb5e21`, adapting owner header, not law or pin. Test the counterexample and preserve valid behavior. No native adapter, runtime permission, production service, identity, Formula evaluator, device, or protected data touched.

## Full engineering cycle

| Stage | State | Actual evidence |
|---|---|---|
| Investigate | EVIDENCED | Original source, review threads, AGENTS.md and owner evidence protocol retrieved. |
| Diagnose | EVIDENCED | Marker-only defect confirmed in actual verifier; prior review counterexample. |
| Plan | EVIDENCED | Bounded intent in PR comment 7702329561. |
| Implement | EVIDENCED | Three source/CI commits; final tested revision above. |
| Test | PASS | GitHub Actions run 49309362385 job 151722432067. |
| Validate | PASS | Actual log: 15 documents checked, zero failures; five regression methods pass, zero failed/skipped. |
| Repair | EVIDENCED | Complete block comparison against existing pinned memory; no governance law change. |
| Retest | PASS | Same exact-head CI includes marker-only, changed law, duplicate marker and tampered memory negatives. |
| Verify | EVIDENCED | GitHub job/log and exact revision readback; no independent verdict. |
| Evidence | EVIDENCED | This record and original PR links; machine-readable companion under evidence/. |
| Checkpoint | EVIDENCED | Source-only result; later documentation commit requires separate final CI readback. |
| Continue | BLOCKED for production | Owner review, actual Formula execution, resource-side grants, independent Veritas, canonical receipt and learning readback outstanding. |

## Test evidence

[Actual workflow](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/actions/runs/49309362385), [job](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/actions/runs/49309362385/job/151722432067). Ubuntu GitHub runner, Node 22; commands `node scripts/verify-universal-formula-governance.mjs` and `node --test scripts/verify-universal-formula-governance.test.mjs`. 15 documents accepted, zero failures. Regression 5/5, zero failed/skipped. Other workflows were not all complete at observation; no claim of complete matrix acceptance. No primary PC or physical device execution.

Contrary evidence: the existing approved-memory candidates across the backbone have two distinct byte identities; removing the first governance header and normalizing outer whitespace produces identical text. This does not establish byte-identical memory authority across the estate. No repin, normalization or new root authorized. Actual authenticated session and full first-read qualification remain unverified.

Rollback: revert the isolated repair commits and this evidence addition under owner review; preserve the original branch and source history. Source-only lesson candidate: pin full mandatory governance content, not markers; preserve separately the immutable reference and actual tested SHA. RECEIPT NOT CREATED. LEDGER NOT UPDATED. Independent production verification NOT_EXECUTED.
