<!-- LEEWAY HEADER — DO NOT REMOVE -->
# Directive 048/049 source-authority map and Creator Workstation gate checkpoint

**Timestamp:** 2026-12-03 America/Chicago  
**Identity:** Codex, bounded contributor; not the Creator, Runtime issuer, Formula authority, Veritas signer or Receipt Authority.  
**Memory authority:** `LOADED`; host contract SHA-256 `7840CAAFC60CE6185A241B56D48D800EFDF02DC33126826C6746DD0D3A3C6F11`.  
**Mission:** Recover original authorities, connect the existing Tablet/Portal/Runtime surfaces, and qualify the first Creator GitHub Workstation without creating a second control plane.

## PROJECT

**Project:** LeeWay Device Bridge, existing Master Tablet, Portal, Runtime Fabric and Creator-first GitHub Workstation acquisition.  
**Owning mission:** Directives 048–049 and the existing Tablet application-platform mission (issue #7).  
**Canonical target:** `LEEWAY-DEVICE-BRIDGE` main `d6e81eb304290f911c03915a268ba16e7e918180`.

## CURRENT GATE

The first implementation gate is now real GitHub metadata inspection and owner-admitted, source-pinned checkout through the existing Device Bridge desktop adapter. Acquisition is not being represented as build, installation, registration, hosting or production acceptance.

## ACCEPTED WORK

Recover the existing Portal, Runtime, Continuum, Tablet and Device Bridge authorities first; connect only missing glue; preserve all existing identity, admission, Veritas, receipt and storage boundaries.

## CONSTRAINTS

No second Tablet, installer, hosting supervisor, database, identity provider, job queue, customer service, payment account or authority. No anonymous Runtime control, arbitrary downloaded script execution, secret disclosure or production claim from source metadata.

## SOURCE AUTHORITY INVENTORY

| Capability | Canonical source / revision | Interface or route | Classification | Evidence / next gate |
|---|---|---|---|---|
| Standards and permanent rules | `LeeWay-Standards` main, recovered refs `fe1eb7065ec0d4da88472fffbf7fc12a5f6cb23d` and `957855798dddbff1fb1581573d625cd68c126d9a` | Governance Markdown | ALREADY BUILT / SOURCE RECOVERED | Governing source; no duplicate contract created. |
| Agent Skills | `LeeWay-Agent-Skills` main `56af70f99a2191291034ff38a4de7c6f295adaa2` | `AGENTS.md`, portability contract | ALREADY BUILT / SOURCE RECOVERED | Skills remain capability providers, not execution proof. |
| Continuum | `LeeWay-Continuum` main `01743fb9f843efdb89906cb1dcea904a2a6aa296` | `createContinuumRoutes()` and existing-brain provider | ALREADY BUILT / CUSTOMER WRITE NOT ADMITTED | Owner/body/capability restrictions preserved; no public anonymous route added. |
| Runtime persistent workplane | Local Runtime Fabric checkout; current worktree is dirty and was read-only inspected | `/api/persistent-workplane/status`, `/jobs`, `/jobs/:id`, `/jobs` POST and `/jobs/:id/control` | ALREADY BUILT / LIVE AUTHORITY NOT CLAIMED | Requires `LEEWAY_WORKPLANE_CONTROL_TOKEN`; Portal must not expose it. |
| Master Tablet | `LeeWay-Agent-Virtual-Tablet` main `b70d08ec2c151964bd40d676480d402177341bd6` | `apps/agent-tablet/src/publishedApps.ts`, `appResolutionBridge.mjs`, `runtimeProductAdmissionDecisionSource.mjs` | PARTIALLY BUILT | Existing tenant/session/runtime admission and published-app registry; imported GitHub Workstation center remains missing glue. |
| Portal | `E:\LeeWay-Work\leeway-portal` (no `.git` metadata; local checkpoints through Directive 045) | `/api/public/product`, `/api/public/distribution`, Zitadel auth, member/device routes | PARTIALLY BUILT | Existing authenticated Portal is further along than the browser-local prototype; no duplicate portal created. |
| Device Bridge | `LEEWAY-DEVICE-BRIDGE` main `d6e81eb304290f911c03915a268ba16e7e918180` | Desktop MCP Bridge and existing C3 admission | ALREADY BUILT / WORKSTATION GLUE ADDED | New GitHub inspect/acquire capability is routed through `Bridge.call()` and existing C3 gates. |
| GitHub Workstation inspection | `operator/github-workstation.mjs` (this change) | `inspectGitHubRepository()` | IMPLEMENTED / TEST QUALIFIED | Real GitHub API metadata, license and exact commit; source-only authority. |
| GitHub Workstation acquisition | `operator/github-workstation.mjs` (this change) | `acquireGitHubRepository()` | IMPLEMENTED / TEST QUALIFIED | MIT-only source checkout, exact revision and manifest; requires owner-admitted `workstation.github.acquire`. |
| REA Analyzer | Existing skills/runtime authority not yet bound to this adapter | No new route created | MISSING GLUE | Must be connected before build admission. |
| Isolated build | Existing Runtime/application build authority not yet bound | No build command added | TRULY UNQUALIFIED | No dependency lifecycle scripts are executed by acquisition. |
| Workstation registry | Tablet registry exists for published apps; imported-app registration contract not yet recovered | No second registry created | MISSING GLUE | Recover owning issue #7 descendant and Runtime registration route before registration. |
| Sovereign hosting | Runtime self-hosted/application gateway sources exist; independent online host not verified | Existing Runtime/application routes | PARTIALLY BUILT / PRODUCTION UNVERIFIED | Requires provider inventory, durable storage and independent survival test. |
| Zitadel customer identity | Portal `server/zitadel-auth.ts` | `/api/auth/login`, callback and session routes | ALREADY BUILT / CONFIGURATION UNBOUND | Genuine issuer, audience, client and session configuration remain external protected dependencies. |
| Veritas / Receipt / Learning | Existing owning repositories and Runtime contracts | Existing pre/post and receipt chain | SOURCE RECOVERED / PRODUCTION UNQUALIFIED | No source catalog or HTTP status is promoted to production proof. |

## ACTUAL SOURCE PROBES

The existing LeeWay repositories were inspected through authenticated/public GitHub source access and bounded local worktrees. Current main revisions recovered for active repositories include:

- `LeeWay-Agent-Skills`: `56af70f99a2191291034ff38a4de7c6f295adaa2`
- `LeeWay-Continuum`: `01743fb9f843efdb89906cb1dcea904a2a6aa296`
- `LeeWay-Agent-Virtual-Tablet`: `b70d08ec2c151964bd40d676480d402177341bd6`
- `LeeWay-Learning-Ledger`: `73b2e729bd2784e75f89fa71924783ca50853baf`
- `LeeWay-Model-Hub`: `13c474df2e3c70c10c196e44e3224931ef22ad98`
- `LeeWay-Edge-GPU`: `6afe632fb3051f89049ba0072e9479e96dd54c22`
- `LeeWay-Voice-Fabric`: `1445228f868b15a40e114be15c974672de10f1a3`
- `LEEWAY-DEVICE-BRIDGE`: `d6e81eb304290f911c03915a268ba16e7e918180`

The recovered Tablet source confirms an existing published-app registry, tenant/session/runtime admission bridge, floating-widget surfaces and update center. It does not yet provide a qualified generic GitHub import/build/hosting path.

The local Portal confirms authenticated Zitadel routes and public product/distribution contracts. It does not expose anonymous Runtime control or claim live Agent Lee, Continuum production writes, customer provisioning or independent hosting.

## IMPLEMENTED CHANGE

The existing Device Bridge desktop adapter now exposes:

- `workstation.github.inspect` — read-only GitHub metadata, license, root-file and exact commit inspection.
- `workstation.github.acquire` — owner-admitted MIT-only source checkout into the bounded desktop workspace, exact revision verification and an actual `workstation.json` manifest.

The acquisition path:

- accepts HTTPS GitHub repositories only;
- never accepts credentials in the repository URL;
- uses the host's `GITHUB_TOKEN` only for API metadata, never serializes it;
- never runs dependency lifecycle scripts, builds, installs, registers or hosts source;
- keeps build, permission, registration, hosting and rollback states explicitly unqualified;
- remains behind the existing Runtime/Formula/Veritas/consent path.

## BLOCKERS

- The Tablet UI is not yet connected to these Bridge tools.
- REA/security analysis, isolated build, Workstation registration, sovereign hosting and rollback remain separate unqualified gates.
- Portal Zitadel production configuration, Runtime control token and independent online infrastructure remain protected dependencies.

## TEST / VALIDATE / RETEST

Executed in the canonical Device Bridge checkout:

```text
node --test tests/github-workstation.test.mjs tests/installation-adapter.test.mjs tests/mcp/runtime-composition.test.mjs
11 passed, 0 failed
```

The actual `DesktopAdapter` branch was exercised with a bounded mock GitHub transport: both new capabilities were discovered and `workstation.github.inspect` returned `SOURCE_QUALIFICATION_READY` with `buildState=NOT_BUILT`.

Actual live GitHub inspection was also run against existing LeeWay repositories:

- `https://github.com/4citeB4U/LeeWay-Continuum` resolved revision `01743fb9f843efdb89906cb1dcea904a2a6aa296`, license `NOASSERTION`, state `SOURCE_QUALIFICATION_BLOCKED`.
- `https://github.com/4citeB4U/LeeWay-Agent-Virtual-Tablet` resolved revision `b70d08ec2c151964bd40d676480d402177341bd6`, no SPDX license returned, state `SOURCE_QUALIFICATION_BLOCKED`.

These are source observations, not installation failures. Neither repository was acquired or mutated.

## COMMANDS / RESULTS

- Device Bridge targeted tests: **11 passed, 0 failed**.
- Device Bridge MCP suite: **183 passed, 0 failed**.
- Existing Portal suite: **5 passed, 0 failed**; `npm run lint`: pass; `npm run build`: pass (Vite emitted only its existing `__dirname` config-loader warning).
- `node --check operator/github-workstation.mjs`: pass.
- `node --check apps/desktop/adapter.mjs`: pass.
- Adapter integration probe discovered both new capabilities and returned `SOURCE_QUALIFICATION_READY` with `buildState=NOT_BUILT`.

## DIFFS

Commit `190b33f` changes only the canonical Device Bridge: protocol schemas, Windows adapter registry, DesktopAdapter routing, the GitHub Workstation source-gate module, its tests and this qualification record. No Portal, Runtime, customer, protected authority or financial state was mutated.

Implementation SHA-256 readback:

- `operator/github-workstation.mjs`: `9BE358FCBFE67F51EFDAC861CC0AB28B3FD85F028AE8AEEEA2BE99FA935C8251`
- `packages/protocol/index.mjs`: `146E3AFD3AC386BD73918DF8BF2FF669B906EDA5E6DF2F03077FAF56A7498D29`
- `apps/desktop/adapter.mjs`: `006AC975B33125FFB0F5D82B370C9E70C5F211218600E6412354805AC32097FA`
- `operator/adapter-registry.json`: `E9C7CAFFD85A7AE19A892C4AA6A715DCF59EC97D38D4AF7BB3CAE35178D138D9`
- `tests/github-workstation.test.mjs`: `FE94CFE3013D7CC649D1ADD9630364BA067C92781EDCECE02127B934F30F6243`

## INDEPENDENT VALIDATION

The source map was reconciled against the current public GitHub revisions listed above, the local Portal checkpoints through Directive 045, the actual Runtime route handlers and the actual Tablet checkout at `b70d08ec2c151964bd40d676480d402177341bd6`. Live GitHub API inspection of two existing LeeWay repositories returned their exact revisions and blocked license qualification states.

## EVIDENCE AGAINST ACCEPTANCE

- No Creator Tablet UI control has yet been connected to the new Bridge tools.
- No genuine eligible third-party MIT application has yet been selected, built or launched.
- REA/security dependency analysis is not yet bound to acquisition.
- No Workstation registration, persistent application state, sovereign hosting or independent-survival test has occurred.
- Portal Zitadel production configuration, Runtime control token, customer provisioning and independent infrastructure remain protected/unverified.
- Directive V23.3 software authority and Veritas production enrollment remain blocked as previously recorded; this Workstation source gate does not bypass them.

## EVIDENCE STATE

Source and test evidence is preserved in this checkpoint and the committed Device Bridge changes. Live GitHub inspection is source evidence only; no external repository was cloned by this engineering turn.

## CAPABILITY STATE

`GitHub inspection=IMPLEMENTED / TEST QUALIFIED`; `GitHub source acquisition=IMPLEMENTED / TEST QUALIFIED / OWNER-C3 REQUIRED`; `REA=UNBOUND`; `isolated build=UNQUALIFIED`; `Workstation registration=UNBOUND`; `sovereign hosting=UNVERIFIED`; `Creator Tablet acceptance=NOT EXECUTED`; `customer release=BLOCKED`.

## SOURCE REFERENCES

- Device Bridge: `https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/tree/d6e81eb304290f911c03915a268ba16e7e918180`
- Tablet: `https://github.com/4citeB4U/LeeWay-Agent-Virtual-Tablet/tree/b70d08ec2c151964bd40d676480d402177341bd6`
- Continuum: `https://github.com/4citeB4U/LeeWay-Continuum/tree/01743fb9f843efdb89906cb1dcea904a2a6aa296`
- Runtime Fabric: local inspected checkout under `C:\Users\Leona\OneDrive\Documents\ChatGPT\Leeway GPU\runtime-fabric` and its existing owning repository.
- Portal: `E:\LeeWay-Work\leeway-portal`, local checkpoints through Directive 045.

## ACTUAL OUTCOMES

`SOURCE_RECOVERY_COMPLETE_FOR_INSPECTED_SURFACES` and `WORKSTATION_SOURCE_GATE_IMPLEMENTED` are supported by source, test and integration evidence. `CREATOR_OPERATION_NOT_YET_QUALIFIED`, `SOVEREIGN_HOSTING_NOT_VERIFIED` and `CUSTOMER_RELEASE_BLOCKED` remain the actual states.

## NEXT ACTION

Recover the Tablet issue #7 descendant application-installation contract and the original REA/Production/Runtime hosting interfaces, then bind the Tablet's Workstation Center to these existing Bridge capabilities. After the Creator reviews a real MIT candidate, the next consequential operation must use the existing owner consent and C3 pre-gates. Build, register, host, update and rollback remain separate gates.

## CHECKPOINT / CONTINUE

**Status:** `SOURCE_RECOVERY_COMPLETE_FOR_INSPECTED_SURFACES / WORKSTATION_SOURCE_GATE_IMPLEMENTED / CREATOR_OPERATION_NOT_YET_QUALIFIED`  
**Protected mutation:** `NONE`  
**Customer release:** `BLOCKED_PENDING_CREATOR_ACCEPTANCE`
