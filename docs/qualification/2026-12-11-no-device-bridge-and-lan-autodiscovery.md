# Device Bridge no-target availability and Android LAN auto-discovery

**Recorded:** 2026-12-11 08:41 America/Chicago  
**Repository:** `4citeB4U/LEEWAY-DEVICE-BRIDGE`  
**Branch / PR:** `fix/no-device-control-plane-20261211` / [PR #157](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/pull/157), draft  
**Source under qualification:** `fd09e30d30409703437a967e72baf6bf06dd17b2`  
**Prior no-target source:** `02a9f9f762b36afcf18a27a1bd83cd6ad8c72d25`  
**Owner scope:** Creator authorized fixing the Bridge and recurring discovery. No new authority, trusted enrollment, pairing, or actuation was authorized by this change.

## Expected and observed

Expected: the MCP control plane remains online when its trusted target registry is empty, and the existing Android LAN provider looks for supported services periodically while its owner-enabled relay service is running. New observations remain untrusted and cannot authorize physical commands.

Observed before repair: the desktop MCP collapsed an empty-target `UNKNOWN_DEVICE` into `DISCOVERY_FAILED`; the Android scanner existed only for manual UI or explicit `device.network.discover` calls. No periodic scan state was readable from the authenticated local bridge.

Smallest repair: preserve the existing desktop MCP no-target distinction and test it through stdio; schedule the existing Android scanner every five minutes inside `RemoteRelayService`; persist its latest scan status and expose that state through the existing authenticated `GET /providers/network` route. The existing boot receiver only resumes a relay already enabled by the owner.

## Safety and scope

- Android discovery actively probes the current LAN with SSDP and DNS-SD for `_home-assistant._tcp.`, `_http._tcp.`, `_googlecast._tcp.`, and `_airplay._tcp.`. This is not universal device discovery and does not scan Bluetooth devices for new pairings, USB, or desktop hosts.
- Discovery runs only when `RemoteRelayService` is enabled and running. It does not depend on successful remote relay authentication. The five-minute schedule is a best-effort service schedule, not a platform-independent always-on guarantee.
- Results are saved as observations with `verified:false`, `trustState:UNTRUSTED_OBSERVATIONS_ONLY`, and `discoveryOnly:true`. No observed target is enrolled, paired, or granted command authority.
- Unknown-target physical commands remain fail-closed under existing admission, passport, and C3 checks.
- Existing source/tests were preserved; no unrelated checkout changes were included. Rollback: revert commit `fd09e30d30409703437a967e72baf6bf06dd17b2` to remove Android scheduling/cache exposure; revert `02a9f9f762b36afcf18a27a1bd83cd6ad8c72d25` and `46a7434993ae58241f53512e1db910239512f792` to remove the no-target MCP behavior.

## Engineering loop

| Stage | State | Evidence / boundary |
|---|---|---|
| Investigate | EVIDENCED | Read canonical `MEMORY.md`, repository `AGENTS.md`, evidence protocol, branch history, existing MCP discovery and Android provider/service/boot/local-server code. |
| Diagnose | EVIDENCED | Empty registry was misclassified as discovery outage; Android scanner was on-demand only; latest scan was not exposed through local bridge. |
| Plan | EVIDENCED | Extend the existing owner-enabled Android relay host and scanner; preserve untrusted observation boundary and no-target command denial. |
| Implement | PASS | Commits `46a7434`, `02a9f9f`, and `fd09e30`; only the scoped MCP implementation/test and Android provider/service/UI/local route/source-contract test were changed. |
| Test | PASS / PARTIAL | Focused source test passed; `npm run test:mcp` passed 185/185. Exact-source Android workflow `48804896917` passed, including `testDebugUnitTest assembleDebug`; exact-source protocol/MCP workflow `48804960504` passed on Ubuntu, Windows, and macOS. Local Gradle invocation was separately blocked before task resolution because no Android SDK is configured in this worktree. |
| Validate | UNVERIFIED | No physical Android/LAN target was exercised. Build success and real-network observation are separate acceptance gates. |
| Repair | NOT_TRIGGERED | No failing assertion was encountered in the scoped local test runs. |
| Retest | NOT_TRIGGERED | No repair-after-test-failure cycle occurred. |
| Verify | BLOCKED | Independent Veritas evaluation was not run. Formula/C3 production qualification was not run. |
| Evidence | EVIDENCED | Source SHA, commands, local test output, local SDK failure and GitHub workflow IDs are recorded here and in the paired JSON. |
| Checkpoint | EVIDENCED | This record and paired JSON are intended for branch readback after commit. |
| Continue | BLOCKED | Await exact-source workflows, required PR review/merge, authorized Android package delivery/install, enabled service state, and live LAN observation. No deployment or main-branch update is claimed. |

## Repeatable test record

- `node tests/network-discovery-provider-source.test.mjs` — PASS; verifies the recurring interval, automatic provider call, trust state, saved latest result, authenticated route, and existing boot resume binding.
- `npm run test:mcp` — PASS, 185 passed, 0 failed, including the real MCP stdio empty-registry test.
- `git diff --check` — PASS before source commit.
- `gradle --no-daemon testDebugUnitTest assembleDebug` in `apps/android` using local Gradle 8.11.1 — BLOCKED before task resolution: `SDK location not found`; no local `ANDROID_HOME`/`sdk.dir` configured. The failed build generated only the ignored/untracked `apps/android/build/` directory.
- Android Build workflow: [run 48804896917](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/actions/runs/48804896917), exact source `fd09e30d30409703437a967e72baf6bf06dd17b2`, SUCCESS. `testDebugUnitTest assembleDebug` passed; produced debug APK 66,462,262 bytes, SHA-256 `574a84100dc5da0e076e8ac356191910f3ca3661426235cc825e8d368ccfaa39`, artifact ID `16533981546`. The workflow's public publish step was skipped under `DEBUG_PUBLICATION_HOLD_OWNER_SIGNED_RELEASE_REQUIRED`.
- Portable protocol and MCP workflow: [run 48804960504](https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/actions/runs/48804960504), exact source `fd09e30d30409703437a967e72baf6bf06dd17b2`, SUCCESS on Ubuntu, Windows, and macOS.

## Authority and release state

- The source branch was pushed to `origin`; PR #157 remains draft and merge-blocked. `main` has not been updated by this work.
- No new service, endpoint, grant, credential, registry authority, trusted enrollment, or public exposure was added. `/providers/network` uses the existing local authenticated bridge.
- No managed deployment or app installation occurred. Android runtime setting, Android device connectivity, local Wi-Fi visibility, and real scan output were not checked.
- Formula: not run. Veritas: not run. Canonical receipt: `RECEIPT NOT CREATED`. Learning Ledger: `LEDGER NOT UPDATED`.
- Next action: obtain required review and use the existing approved Android release/install path before physical network validation; then read `/providers/network` from the live host and verify recurring scans across a service restart.
