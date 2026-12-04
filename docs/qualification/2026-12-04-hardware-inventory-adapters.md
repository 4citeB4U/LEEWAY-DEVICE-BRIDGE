# LeeWay Device Bridge — Read-only Hardware Inventory Adapter Qualification

Date: 2026-12-04 (America/Chicago)
Mission: Directive 061 Continuation 015
Authority: Existing Device Bridge adapters and Runtime admission; no new authority

## Engineering loop

**Investigate** — The existing physical adapters exposed Android `device.info`, Android health/apps, and Apple Windows-host USB identity. Windows `pc-primary` exposed only owner-passport-bound `device.info`/health. No Linux physical adapter or common hardware-inventory capability existed.

**Diagnose** — The missing capability was an adapter seam, not a missing UI. Hardware results must remain OS observations; they cannot imply package identity, pinouts, physical geometry, electrical specifications, Formula approval, Veritas, or production readiness.

**Plan** — Extend the existing protocol with one read-only `device.hardware.inventory` capability. Implement platform-specific observations in the existing Android, Apple, Windows, and Linux adapters. Preserve `Bridge.call()` admission, pre/post receipts, trusted registry and owner passport gates.

**Implement** — Added `device.hardware.inventory` to `packages/protocol/index.mjs`; added Android `getprop`, Apple Windows PnP, Windows CIM and Linux sysfs/proc observations; added `physical-linux` configuration to the existing MCP factory. No new bridge, gateway, identity, or execution authority was introduced.

**Test** — `node --test tests/physical-hardware-inventory.test.mjs tests/mcp/physical-usb-composition.test.mjs tests/windows-pc-primary.test.mjs`: 15 passed, 0 failed. `npm run test:mcp`: 183 passed, 0 failed. Installation, iLoader, CLI and whitespace checks also passed.

**Validate** — A live Windows read-only CIM probe returned one processor, two memory modules, two graphics adapters, two storage devices, one motherboard, four physical network adapters and three USB controllers. Graphics names observed were Intel(R) Graphics and NVIDIA GeForce RTX 5060 Laptop GPU. Results were classified `OS_REPORTED_METADATA`.

**Repair / Retest** — The first regression run exposed expected capability-list assertions; the canonical tests were updated to include the new read-only capability and the full MCP suite was rerun green.

**Verify** — Independent Veritas and production deployment were not available in this session. Source and local adapter behavior are qualified only at `SOURCE_IMPLEMENTED`/`TESTED` scope.

**Evidence** —

| Source | SHA-256 |
|---|---|
| `operator/physical-adapters.mjs` | `ED5D4111C8955CF37D6161A36C9291493BFDBDFBF25A93B45BC10D9094E544F3` |
| `operator/windows-pc-primary.mjs` | `B84BD102963C6B9C8BFF5465211F93502CDA45A71E5BFADFCDD68CAFEABFDBDC` |
| `packages/protocol/index.mjs` | `A86A095129AC62DD4F112ACC7DD67F0251E2A9EB37E55D69931048932F0A4672` |
| `apps/desktop/mcp-server.mjs` | `777EBAAD3AA1E9E34F0A3574097CC90E60E694226B317F5A392E0F43F3F97EE8` |
| `tests/physical-hardware-inventory.test.mjs` | `CD548C79DADFE50A9024400B6BC3FC6338247D975DFF8573EDC594AAEB28A36C` |
| `operator/adapter-registry.json` | `964793985C73DE35ABE39416969FAB57427E2555815FA05C7053032AA5549170` |

**Checkpoint** — This document records the adapter qualification. The canonical Tablet continuity checkpoint was updated separately with the same source hashes and live observation. Source retention commits are `5798facafc04412b2fe202f9a6a11c6acbdc4da6` and `f1f272a158f563ca039afb328f76cb483bdd140b`.

**Continue** — The next gate is owner-controlled deployment/rebind of the existing relay repair and authenticated Runtime admission for `device.hardware.inventory`. Android, Apple native iOS, Linux physical, GPU LUID mapping, thermal/power/PCIe topology, browser native host, Veritas and Receipt Authority remain unqualified until their original providers return current evidence.

## Acceptance limits

- No physical device package, connector pinout, PCB trace, exact CAD geometry, electrical measurement, thermal measurement, or PCIe relationship is claimed.
- Apple output is explicitly Windows-host USB observation; it is not native iOS execution.
- Configured or advertised capability does not confer execution authority.
- No production deployment, independent verification, or Creator approval was performed by this source change.
