# Windows Device App Launch — Source and CI Qualification

LEEWAY HEADER — DO NOT REMOVE<br>
REGION: LEEWAY.DEVICE_BRIDGE.QUALIFICATION<br>
TAG: WINDOWS_DEVICE_APPS_LAUNCH_SOURCE_CI_20261211<br>
WHO: Creator-authorized Device Bridge engineering work.<br>
WHAT: Record the scoped Windows `device.apps.launch` implementation and exact source/CI evidence.<br>
WHEN: 2026-12-11.<br>
WHERE: `4citeB4U/LEEWAY-DEVICE-BRIDGE`, draft PR #156.<br>
WHY: Preserve the repair and its tested revision without promoting source CI into device or production acceptance.<br>
HOW: Exact commit, focused local checks, cross-platform workflow readback, and explicit release limits.<br>
AUTHORITY: ENGINEERING_SOURCE_CI_EVIDENCE ONLY; not a canonical Formula decision, Veritas attestation, Receipt Ledger entry, or production qualification.<br>
LICENSE: Existing repository terms.

## Identity, continuity, and approved scope

- Canonical repository: [4citeB4U/LEEWAY-DEVICE-BRIDGE](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE).
- Feature branch: `fix/windows-device-app-launch-20261211`.
- Tested source commit: `a3dec26d5b225fdbdc2a40993ae5c07ed7de8ad9`, parent/base `d6e81eb304290f911c03915a268ba16e7e918180`.
- Draft PR: [#156](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/pull/156), targeting `main`. The local branch and `origin` branch both identified the tested source commit before this evidence-only update.
- Approved disposition: submit the narrow repair through a PR; keep it unmerged until its `apps/desktop/adapter.mjs` overlap with open PR #127 is reconciled.
- Changed source files in the tested commit:
  - `apps/desktop/adapter.mjs` — SHA-256 `6BCEF6A082D1B8BA59389C262766184705C9CF7A10F7DCEE9B049CBBAD229D48`.
  - `tests/mcp/desktop-process-execution.test.mjs` — SHA-256 `D0D58881CAB80CBCAD2040CD1070CE3CAD1A7F8C34413CF2A0ADD91B00434592`.
- The tested commit changes only those two files (40 insertions, 1 deletion). This record and its JSON companion are evidence-only additions and do not alter the tested implementation.

## Expected behavior, observed gap, and smallest repair

**Expected:** The existing protocol-defined `device.apps.launch` capability is discovered and dispatched by the Windows `DesktopAdapter`, without advertising it on unsupported platforms.

**Observed before repair:** The protocol already defined the capability, but Windows `DesktopAdapter.discover()` did not expose it and `execute()` had no implementation.

**Repair:** Add Windows-only discovery and bounded dispatch. Validate the package identity, resolve the installed Start Menu AppID/package through Windows facilities, launch via Explorer, and return a PID only after the package process is observed. This does not claim foreground-window verification.

**Scope exclusions:** No protocol/schema changes, other platform adapters, general shell capability, hosted Runtime/HTTP behavior, device permissions, public deployment, or physical-device action.

## Safety and rollback

- Source is isolated on the feature branch; `main` was not modified and no deployment occurred.
- Rollback is a reviewed revert of commit `a3dec26d5b225fdbdc2a40993ae5c07ed7de8ad9` on the feature branch, with conflict review if PR #127 has first been integrated. Do not reset shared history or alter `main`.
- No production credentials or dependency manifests were changed. `npm ci` restored the locked local dependencies; its three reported dependency advisories (moderate, high, critical) were not remediated in this scoped change.

## Engineering loop

| Stage | Status | Evidence / boundary |
|---|---|---|
| INVESTIGATE | EVIDENCED | Reviewed the protocol capability, Windows adapter, focused adapter tests, prior checkpoint, and exact base/source identities. |
| DIAGNOSE | EVIDENCED | Windows discovery and dispatch were the missing boundary; the protocol schema already contained the operation. |
| PLAN | EVIDENCED | Keep the implementation Windows-only, validate package identity, avoid shell parsing, add focused regression coverage, and use an isolated PR. |
| IMPLEMENT | EVIDENCED | Source commit `a3dec26d5b225fdbdc2a40993ae5c07ed7de8ad9`; two files only. |
| TEST | PASS — LOCAL AND CI | Focused commands passed locally; run 48796498571 passed its Linux, Windows, and macOS matrix at the exact source SHA. |
| VALIDATE | PASS — SOURCE SCOPE ONLY | The PR diff is limited to the adapter and its test; CI exercised MCP, vision fail-closed, CLI probe, and trusted-composition regression steps. It does not qualify a live device or production path. |
| REPAIR | EVIDENCED — ENVIRONMENT ONLY | The first local test attempt could not load `zod`; `npm ci` restored dependencies. No source repair after the passing test run was needed. |
| RETEST | PASS — LOCAL | Re-ran the focused tests after dependency restoration: 14 passed, 0 failed. CI subsequently passed at the same implementation SHA. |
| VERIFY | SOURCE/CI VERIFIED; RELEASE BLOCKED | Read back workflow run and all three job conclusions. PR #156 has no PR-attached check statuses; the run was manually dispatched against the exact head. |
| EVIDENCE | RECORDED | This Markdown record and its scoped JSON companion. Neither is a canonical Veritas or receipt record. |
| CHECKPOINT | OPEN | PR #156 remains draft; PR #127 overlap and issue #109 remain open gates. |
| CONTINUE | REQUIRED | Reconcile the shared adapter edit with PR #127, then obtain PR-attached checks/review before any merge decision. The #109 runtime/HTTP 502 and physical qualification gates remain separate. |

## Exact local and GitHub CI evidence

Local checks on the tested source commit:

- `node --check apps\desktop\adapter.mjs` — passed.
- `node --test tests\mcp\desktop-process-execution.test.mjs tests\mcp\windows-ui-composer-contract.test.mjs` — 14 passed, 0 failed.
- `git diff --check` — passed.
- Initial focused test attempt failed because `zod` was missing from the local install. `npm ci` restored dependencies; the focused test command then passed. No dependency manifest or lockfile changed.

GitHub workflow: [run 48796498571 — Portable protocol and MCP](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/actions/runs/48796498571).

- Event: `workflow_dispatch` (manual run because no workflow run or PR check was reported for the draft PR).
- Tested head SHA: `a3dec26d5b225fdbdc2a40993ae5c07ed7de8ad9`.
- Overall conclusion: `success`, completed 2026-12-11 13:54:06 UTC.
- `ubuntu-latest`, job 150022938166 — success.
- `windows-latest`, job 150022938089 — success.
- `macos-latest`, job 150022937587 — success.
- Each job passed `npm ci --ignore-scripts`, `npm run test:mcp`, the bound Vision-provider fail-closed test, `npm run test:cli`, and the trusted-composition startup regression.
- GitHub emitted a non-blocking warning that `actions/checkout@v4` and `actions/setup-node@v4` target deprecated Node.js 20 and were forced to Node.js 24.
- `gh pr checks 156` reported no checks on the branch after the workflow completed. The manual run proves the workflow matrix at the exact commit; it is not an attached required-check result or review approval.

## Formula, runtime, Veritas, receipt, and production boundary

- Formula health/recovery was attempted; the Formula MCP health call returned `fetch failed`. `FORMULA_EVALUATOR_STATE=UNEXPOSED`; `FORMULA_EXECUTION_STATE=NOT_EXECUTED`. No task Formula input, evaluation, score, or decision hash was produced.
- No Device Bridge runtime or physical device operation was performed in this continuation. The December 10 local checkpoint's Notepad launch/terminate report is historical only; it was not re-run or bound here to a canonical receipt for this source SHA.
- `VERITAS=NOT_RUN`: no independent Veritas PRE/POST or production acceptance result.
- `RECEIPT NOT CREATED`; `LEARNING LEDGER NOT UPDATED`. No canonical provider readback was observed.
- PR #127 remains open and changes `apps/desktop/adapter.mjs`, overlapping this repair's discovery edit. Keep PR #156 unmerged until the two changes are reconciled.
- Issue #109 remains open for the broader authenticated Runtime-to-Bridge HTTP 502 and physical-qualification blockers. This source repair does not close or resolve it.
- No merge to `main`, deployment, production PASS, or real-device acceptance is claimed.

## Next gate

Reconcile the adapter overlap with PR #127 without discarding either scoped change. Then obtain an exact-head PR check/review before making any merge decision. Production acceptance remains blocked on the independent #109/runtime, authorized live-device, Veritas, and canonical receipt gates.

Structured companion: [`2026-12-11-windows-device-app-launch-source-ci.json`](../../evidence/2026-12-11-windows-device-app-launch-source-ci.json).
