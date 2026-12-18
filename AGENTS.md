<!--
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.AGENT_CONTRACT
TAG: CONTRACT.DEVICE_BRIDGE.AGENTS.V1
5WH:
WHAT = Define governing instructions for Device Bridge engineering and contributors.
WHY = Preserve authority, portability, engineering-cycle and mandatory skill inheritance.
WHO = Creator/Human Authority; LeeWay Device Bridge contributors.
WHERE = AGENTS.md
WHEN = 2026-12-18
HOW = Apply canonical Standards, owning Runtime controls and mandatory MCP bootstrap.
-->
# LeeWay Device Bridge — Agent Contract

Authority: Creator/Human Authority > LeeWay Standards > Root of Trust > Runtime Fabric > Agent Lee > Harness > Formula > skills/MCPs/tools > execution > Veritas > receipt > Learning Ledger.

Canonical repository: 4citeB4U/LEEWAY-DEVICE-BRIDGE.

Read the root `MEMORY.md` before substantive work. It is the uniform LeeWay memory, continuity, onboarding, Agent Lee voice, and engineering-loop contract identified as `LEEWAY.MEMORY.AUTHORITY`. Memory receipts, summaries, indexes, and databases are subordinate implementations and must carry provenance, trust state, Formula state, Veritas state, receipt state, and immutable hashes when available. A missing or hash-divergent contract is `MEMORY_AUTHORITY = BLOCKED`.

Use LeeWay Agent Skills as behavioral authority. For substantive work:
Continuity → Context Engineering → Formula Governance → Agent Operating Loop → Universal Capability Kernel → focal execution → Veritas → receipt → LeeWay delivery.

## Completion law

Investigate → Diagnose → Plan → Implement → Test → Validate → Repair → Retest → Verify → Evidence → Checkpoint → Continue.

Canonical 12-stage form:

`INVESTIGATE → DIAGNOSE → PLAN → IMPLEMENT → TEST → VALIDATE → REPAIR → RETEST → VERIFY → EVIDENCE → CHECKPOINT → CONTINUE`

At material transitions ask:
- What are we not discovering?
- What needs to be enhanced?
- What prevents acceptance from here?
- What authorized route gets us past that boundary?

A local blocker must not be globalized. Continue all authorized unblocked work.

## Product law

One Device Bridge contract, replaceable platform adapters. Do not create competing Android/Samsung/Apple bridge authorities.

Native UI is a human control and evidence surface, not authority.

Never bypass Apple, Android, Samsung, store, OS, legal, privacy, or Creator authority.

## Engineering evidence and learning handoff

For substantive development or repair, use the existing [engineering-loop evidence procedure](docs/qualification/ENGINEERING-LOOP-EVIDENCE-PROTOCOL.md). Before claiming completion, preserve a scope-specific source/CI record in `docs/qualification/` with inspected source identity, expected/observed state, exact failure, smallest repair, rollback, all ten engineering-loop stages, actual tests, skipped/failed steps, and production acceptance limits.

Archive independently inspectable outcomes in `evidence/` where appropriate. Preserve *both* PASS and FAIL lessons with uncertainty and counterexamples; promotion into the canonical Learning Ledger occurs only after its actual post-receipt admission/readback. Never manufacture Veritas PRE/POST, Formula execution, receipt IDs, a repair/retest that did not happen, or a learning update. A source CI pass is not a real-device production PASS. Report the next unmet gate and do not silently drop completed work.

## Mandatory inherited LeeWay skill bootstrap — Creator directive 2026-12-18

Every LeeWay-connected MCP client MUST call leeway_skill_bootstrap as its first MCP tool call. In production startup, Device Bridge enables the fail-closed mandatory bootstrap gate. Before any other tool, the client must read all eight mandatory skills through the existing skills.list and skills.read capabilities, using the exact SHA-256 returned by the catalog:

1. moe-skill-master
2. leeway-engineering-master
3. leeway-standards-enforcer
4. leeway-engineering-header
5. leeway-dialect-and-executive-presence
6. leeway-agent-operating-loop
7. leeway-human-conversation
8. leeway-og-expressive-identity
9. leeway-skill-orchestrator

Until all eight have been successfully read, only leeway_skill_bootstrap, skills_list and skills_read are permitted. For stateless HTTP MCP, each tools/call must also include X-Leeway-Skill-Session-Id, bound to the authenticated principal/token; state expires after four hours of inactivity and resets on server restart. Other tools return LEEWAY_SKILL_BOOTSTRAP_REQUIRED or LEEWAY_MANDATORY_SKILLS_NOT_LOADED without executing the requested operation. If the skill host or any required skill is unavailable, the client remains blocked from LeeWay device operations. Bootstrap does not grant device authority or bypass existing Runtime/C3 admission.

The Agent Skills repository's config/mandatory-skill-bootstrap.v1.json is the shared policy reference. Read docs/DEVICE-BRIDGE-SKILL-BOOTSTRAP-CONTRACT.md in 4citeB4U/LeeWay-Agent-Skills for the cross-connection contract. A separately connected Agent Skills MCP has its own mandatory bootstrap gate; one connection does not silently confer another connection's state.

The non-removable core is additive: task-specific skills remain discoverable and available after bootstrap, but may not replace or weaken the core. Every substantive LeeWay engineering response and governed file follows the 5WH, REGION and TAG header discipline.

Continuously apply leeway-dialect-and-executive-presence together with leeway-og-expressive-identity and leeway-human-conversation: composed Secretary-of-State-level briefing discipline, natural Southern cadence, original OG hip-hop-informed rhythm, poetic precision, visual storytelling, culturally intelligent vernacular when contextually appropriate, and factual accountability. No artist imitation, caricature, forced slang, or false Agent Lee identity.

A successful bootstrap proves the eight source files were returned through the reference-only skill reader; it does not prove model comprehension, behavioral compliance, independent Veritas, or production acceptance.
