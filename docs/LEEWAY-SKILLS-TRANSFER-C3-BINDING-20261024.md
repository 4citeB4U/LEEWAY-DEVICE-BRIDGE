<!--
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.C3.SKILLS_AND_FILE_PARITY
TAG: LEEWAY.C3.SKILLS_READONLY_AND_RECONNECTABLE_FILE_TRANSFER_V2
5WH:
WHAT = Define canonical Agent Skills reference loading and bounded file-transfer behavior for Device Bridge.
WHY = Reuse one skill authority, enforce mandatory inherited skills, and prevent local fixture tests from being mistaken for production verification.
WHO = LeeWay Industries; Creator/Human Authority; Device Bridge and Agent Skills maintainers.
WHERE = docs/LEEWAY-SKILLS-TRANSFER-C3-BINDING-20261024.md
WHEN = 2026-12-18
HOW = Configured reference-only skill catalog, mandatory hash-read bootstrap, existing Bridge execution admission and bounded file-transfer primitives.
AUTHORITY: SOURCE_REVIEW_ONLY; not independently approved Veritas or production deployment.
LICENSE: MIT.
-->

## Reuse, do not rebuild

The existing `4citeB4U/LeeWay-Agent-Skills` repository already contains
the source `skills/leeway-device-bridge/SKILL.md`, the
`skills/leeway-continuity-authority/SKILL.md`, and an MCP server with
portable SKILL.md discovery. Do not copy those files into Device Bridge or
construct another workflow executor.

Configure only the existing **desktop** device in its MCP configuration,
under its already-required `workspace` key, with:

```json
{
  "id": "example-owner-desktop",
  "type": "desktop",
  "workspace": "./approved-workspace",
  "skillsRoot": "<deployment-relative path to approved LeeWay-Agent-Skills/skills>",
  "grants": ["skills.list", "skills.read"]
}
```

This is a **partial example device object** only, not a complete deployment
configuration or production permission. The example intentionally uses a deployment placeholder, not a user-machine path. The configuration loader resolves a deployment-relative skillsRoot against the configured base; do not hardcode a contributor's home directory. `skillsRoot` may remain absent for legacy non-production discovery, but it is REQUIRED for production LeeWay MCP when mandatory bootstrap is enabled. If no approved skill source is configured or any mandatory skill is missing, bootstrap fails closed and LeeWay tools remain blocked. A production deployment must provision the same canonical Agent Skills revision for every tenant and platform. A trusted host may instead inject a server-side resolveSkillSource provider backed by the separately connected Agent Skills MCP; this provider is host-controlled, never client-supplied. If neither the configured skillsRoot source nor the trusted provider is available, bootstrap fails closed. `skills.list` supplies canonical path-derived skill IDs,
metadata, file SHA-256, source and a separate `executionAuthorized:false`
field. `skills.read` requires the exact current SHA-256 and returns
reference text; it cannot execute a skill. Normal skills.list and skills.read tool calls go through existing Bridge.call grants, Formula/Veritas/owner admission and receipt boundaries. The mandatory bootstrap uses the adapter's narrowly bounded reference-only catalog read to deliver and hash-check the nine required SKILL.md sources before any other MCP tool; it does not execute a skill workflow, issue a device command, or mint a canonical execution receipt. All subsequent LeeWay tool and device operations remain subject to normal Bridge.call and Runtime admission. Neither an MCP listTools response nor an instruction file authorizes sensitive device capabilities.

The separate canonical Skills MCP server remains the source of actual skill
execution/tool implementations. The future `skills.invoke` bridge operation
must delegate there **only** after independently authenticated production
preflight, strict skill/tool allowlisting, request-bound receipts, safe
cross-host transport and a verified Veritas POST.

## File transfer / directory lifecycle

- `device.files.read_binary`: 256 KiB SHA-256 chunk and byte offsets.
- `device.files.write_binary`: create-only base64 chunk with expected hash.
- `device.files.append_binary`: resume on a new adapter instance by
  supplying `expectedOffset`, entire current `expectedSha256`,
  chunk `expectedChunkSha256`, then one <=256 KiB payload. Data is written
  to the workspace file with an exclusive on-disk append lock and fsync.
  A stale replay fails on offset/hash mismatch. Current file cap: 128 MiB.
- `device.files.hash`: prove current length/hash before retrying a failed or
  interrupted transfer. Never blindly retry after unknown outcome.
- `device.directories.page`: stable sorted directory entries with
  `snapshotSha256`, next offset and rejection if a subsequent page supplies
  a stale snapshot.

These primitives do not yet replace a dedicated high-throughput multi-device
transfer protocol with per-device cryptographic transfer receipts. They are
bounded acceptance candidates, not a production certification.

## Outstanding production gates

1. The independent Veritas production signer root list is empty. LEO review
   signatures are candidate-only; they cannot be promoted via a boolean.
2. The protected runtime must load the exact reviewed Bridge/Runtime Fabric
   commits and prove independent PRE, native execution and POST for one
   owner-approved request.
3. Validate signed, recoverable receipts and Learning Ledger admission, with
   exact correlation. Existing healthy Receipt Ledger alone is insufficient.
4. Install/activate real Bridge services with authenticated pairing, platform
   permission controls, STOP/reconnect and a restart-safe session ledger.
5. Finish PDF/DOCX authoring through existing document tooling, configuration,
   user identity, call history, usage and verified device online status.
6. Treat Agent Skills workflow execution separately from reference discovery;
   never silently turn `SKILL_AVAILABLE` into `WORKFLOW_EXECUTED`.
