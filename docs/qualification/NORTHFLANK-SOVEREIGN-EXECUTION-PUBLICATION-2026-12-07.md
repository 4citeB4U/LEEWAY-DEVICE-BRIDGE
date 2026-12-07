# Northflank sovereign execution publication — source qualification

Time: 2026-12-07, America/Chicago. Authority: Creator-directed repair of the existing `4citeB4U/LEEWAY-DEVICE-BRIDGE`; original Zitadel and Runtime Fabric remain the authorization and execution authorities. This is source/CI evidence, not Veritas or production admission.

## Twelve-stage record

1. **INVESTIGATE:** The 2026-11-30 sovereign-upstream checkpoint establishes the Northflank gateway as client endpoint and the original workstation Runtime as command authority. The managed server preserves the bearer token but sets `executionEnabled:false` for its local tool publication, leaving ChatGPT with seven read/discovery tools.
2. **DIAGNOSE:** A client cannot invoke the original Runtime's process/app tools when the managed `tools/list` withholds their schemas, despite an explicitly configured sovereign upstream. The managed wrapper previously forwarded every authenticated `tools/call` without its own read/execute name check; the upstream remained the final admission gate.
3. **PLAN:** Publish the existing canonical tool contract only to Zitadel owner tokens with `device.bridge.execute` when the exact HTTPS upstream is configured. Deny a read token's non-read `tools/call` before forwarding. Preserve local initialize, discovery, operating contract, Runtime admission, and fallback. Rollback: revert this patch on the managed branch and let Northflank redeploy the prior read-only revision.
4. **IMPLEMENT:** Commit `4356dc4` on `repair/northflank-execute-tool-publication-20261207` changes only `start-managed-device-mcp.mjs` and its sovereign-upstream test. Draft PR #150 carries the change. No production deployment occurred during source qualification.
5. **TEST:** GitHub Actions isolated runners executed the existing source and protocol checks on Ubuntu, Windows, macOS, plus Android build. PR #150 checks all returned PASS; `git diff --check` returned exit 0. The new fixture asserts read token/non-read tool returns HTTP 403 with no forward and execute token forwards to the configured upstream. The fixture does not execute a physical process.
6. **VALIDATE:** Existing `zitadel-owner-execution.test.mjs` separately checks that read-scope clients see only seven tools and execute-scope clients see canonical execute tools when the handler is enabled. This is source evidence only. Live Northflank tool listing and physical process execution are NOT_EXECUTED for this patch.
7. **REPAIR:** No CI repair was needed; all checks passed. Live integration remains unproven.
8. **RETEST:** The cross-platform CI matrix and negative scope path passed in isolated runners. No production retest is claimed.
9. **VERIFY:** Independent Veritas has not evaluated this change. Original Receipt Authority issued no receipt; Learning Ledger admission has not occurred.
10. **EVIDENCE:** Source commit `4356dc4`, draft PR `https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE/pull/150`, GitHub Actions check results, inspected diff, and the prior 2026-11-30 sovereign-upstream checkpoint.
11. **CHECKPOINT:** CI-qualified source candidate only. Deployed production revision remains `59ba57e`; ChatGPT/Gemini process control remains NOT_EXECUTED. The managed gateway's zero local registry remains distinct from the separately observed sovereign Runtime `pc-primary` registration. A configured upstream is a route, not independent proof of live Runtime, Formula, Veritas, or receipts.
12. **CONTINUE:** Review the scope gate and merge only when the existing owner/Runtime architecture is preserved. After rollout, obtain an execute-scope owner client session, verify `tools/list` and one bounded harmless process call through Northflank, inspect original Runtime/Veritas/receipt outputs, and roll back on any scope leak or route mismatch. Gemini OAuth discovery remains a separate failing client gate.

No original data, Formula, issuer, signer, registry, receipt, or production authority was replaced.
