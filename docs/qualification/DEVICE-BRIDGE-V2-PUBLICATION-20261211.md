# LeeWay Device Bridge V2 Publication Handoff — 2026-12-11

LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE_BRIDGE.QUALIFICATION
TAG: DEVICE_BRIDGE_V2_PUBLICATION_HANDOFF_20261211
WHO: LeeWay Industries / Creator-authorized contributors
WHAT: Record coordinated PR 141/158 release evidence and remaining governance gates
WHEN: 2026-12-11
WHERE: Canonical Device Bridge repository, PR 141 and PR 158
WHY: Preserve approved V2 source, exact test evidence and honest publication limits
HOW: Source merge, React build, source tests, GitHub Actions, independent review gate
AUTHORITY: Source/release evidence only; no Veritas, Receipt Authority, runtime or physical release authority
LICENSE: MIT

## Identity

- Repository: `4citeB4U/LEEWAY-DEVICE-BRIDGE`
- Canonical main observed: `d6e81eb304290f911c03915a268ba16e7e918180`
- PR 141 head repaired: `0dd9433e2035e0fd6ba351df79d2706f0b6e1cb6`
- PR 158 approved commit: `645b08a543970a2721e56604027cf9e32d72a6ae`
- Coordinated branch: `integration/device-console-ui-promotion-20261124`
- Approved preview source: `docs/qualification/device-bridge-v2-creator-preview.html`

## Classification

- **ALREADY BUILT:** canonical React console, Zitadel/OIDC session boundary, onboarding contract, package trust holds, legacy PWA and Android package paths.
- **PARTIALLY BUILT:** approved V2 preview preserved with the canonical app and Pages workflow.
- **MISSING GLUE:** independent review approval and live Runtime/OIDC/onboarding deployment.
- **NOT_EXECUTED:** physical native installation, signed Apple/Android production qualification, Formula, independent Veritas, canonical receipt write/readback, Continuum and Learning Ledger admission.

## Creator-branded UI replacement

- Exact attachment: `e:\leeway-device-bridge-v2-branded.html`
- Canonical app asset: `console-ui/public/qualification/leeway-device-bridge-v2-branded.html`
- Public qualification copy: `docs/qualification/leeway-device-bridge-v2-branded.html`
- SHA-256: `F94A5F96499E7259DC8779BFF1E7E2BA76B53DF8D8594D2DAFDCD5ABDA1C74D1`
- The authenticated Creator workspace now mounts this exact UI after loading, sign-in and onboarding gates.
- Customer isolation remains intact; customer accounts route to the customer workspace.
- The embedded UI performs no native installation and preserves the existing Android signing-security hold disclosure.

## Engineering loop

- Investigate: PASS — canonical repository, branches, PR 141, PR 158 and main ruleset inspected.
- Diagnose: PASS — required `governance` check had no emitting workflow; PR 141/158 lacked independent approval.
- Plan: PASS — preserve PR 141 canonical app; coordinate exact PR 158 approved preview commit; emit governance check.
- Implement: PASS — governance workflow and Pages preview publication added to PR 141 branch.
- Test: PASS — 16/16 Node source tests passed; React `tsc --noEmit` passed; Vite production build passed.
- Validate: PASS — ruleset and exact branch/commit state inspected.
- Repair: PASS — exact approved preview and brand assertions corrected.
- Retest: PASS — coordinated source suite passed.
- Verify: OBSERVED — GitHub `Governance` check passed; GitHub `Device Console UI Pages Promotion` check passed.
- Evidence: PASS for source scope; physical/runtime evidence remains not executed.
- Checkpoint: ACTIVE — merge blocked by independent approval and Android PR check resolution.
- Continue: independent authorized review, merge, Pages deployment and public readback.

## Exact test evidence

- `npm ci --no-audit --no-fund`
- `npm run lint`
- `npm run build`
- `node --test tests/console-ui-promotion.test.mjs tests/universal-release-source.test.mjs tests/apple-native-package-contract.test.mjs`

## Security holds

- Android signing hold #107 remains in effect.
- Unsigned Apple IPA and Android debug APK remain explicitly developer-only, not production-qualified.
- Browser-only PWA installation does not claim native package qualification.

## Rollback

Rollback is the pre-repair PR 141 head `6d015e085624127e08b991d82d3df9444147a8e8` or canonical main `d6e81eb304290f911c03915a268ba16e7e918180`. No production branch mutation or GitHub Pages source mutation has been performed by this handoff.
