# Device Bridge sovereign-upstream repair checkpoint — 2026-11-30

LEEWAY HEADER — DO NOT REMOVE

- `IDENTITY`: Codex operating under Creator authority for Leonard Lee / `4citeB4U`.
- `PROJECT`: `LEEWAY-DEVICE-BRIDGE`.
- `MASTER_CHECKPOINT`: 2026-11-30T23:35:13-06:00 (`America/Chicago`).
- `GATE`: `LIVE_REPAIR_PASS__EXTERNAL_OAUTH_CLIENT_CALL_NOT_EXECUTED`.
- `SOURCE_COMMIT`: `b340ee83541a4ffa16029dee4f6615afc7952df3`.
- `DEPLOYED_BRANCH`: `repair/approved-managed-registry-binding-20261125`.
- `ROLLBACK`: restore branch head `52f74e5f417eae2a4aabc2c62f9dc331a8ae1650` and remove `LEEWAY_MANAGED_DEVICE_UPSTREAM` from the Northflank service.

## Situation and pressure

The public Northflank connector was healthy only as a discovery shell. Its managed registry reported no registered adapters while the sovereign relay already had the real Windows workstation, `pc-primary`, connected and capable of executing Bridge tools. The parent failure was therefore not missing device capability; it was a severed routing boundary between the managed OAuth endpoint and the live sovereign runtime.

## Closed engineering loop

1. **INVESTIGATE** — recovered the prior fresh-start and managed-registry checkpoints; probed Render, Northflank, the loopback relay, the workstation relay agent, Tailscale Funnel, and the scheduled ingress task.
2. **DIAGNOSE** — isolated two concrete failures: the public Funnel root targeted a dead listener, and Northflank terminated at an empty managed registry instead of forwarding to the sovereign runtime.
3. **PLAN** — preserve the existing managed connector URL and Zitadel audience; restore strict authenticated ingress on the workstation; add a bearer-preserving, bounded managed forwarding seam.
4. **IMPLEMENT** — restored the loopback Zitadel ingress on port `4271`, repaired Funnel routing, made the ingress reboot-persistent, and added `LEEWAY_MANAGED_DEVICE_UPSTREAM` support to `start-managed-device-mcp.mjs`.
5. **TEST** — `npm run test:mcp` completed with 213 tests passed, 0 failed, 0 skipped; `git diff --check` exited 0.
6. **VALIDATE** — Northflank deployed commit `b340ee8`; `/healthz` reports `SOVEREIGN_RUNTIME_UPSTREAM`, `/readyz` returns 200, and protected-resource metadata exposes the existing resource and issuer.
7. **REPAIR** — replaced the empty-registry terminal path with strict Zitadel authentication followed by bounded forwarding to the sovereign `/mcp` endpoint. No execution authority moved into Northflank.
8. **RETEST** — unauthenticated public MCP POST returns 401; the sovereign relay still lists one online device and the expected read tools.
9. **VERIFY** — a real local relay `device_health` call reached `pc-primary` and returned `ONLINE` / `ACTIVE` with device receipt `rcpt-1796103292091`. Independent Veritas was not executed and is not claimed.
10. **EVIDENCE** — source commit, live HTTP responses, Northflank deployment state, scheduled-task state, test counts, and device receipt are preserved below.
11. **CHECKPOINT** — this record was written at the material stop and must be read back before continuity is claimed.
12. **CONTINUE** — the next independent acceptance action is one authenticated `device_health` call from an enrolled external OAuth client (ChatGPT, Gemini, or VS Code) through the unchanged Northflank connector URL.

## Accepted architecture

- Northflank remains the stable public connector endpoint.
- Zitadel remains the owner/scope authority at the managed edge and at the workstation ingress.
- The sovereign workstation relay remains the device registry and command authority.
- Managed forwarding preserves the original bearer token; the workstation ingress issues the per-command relay authorization only after its own owner/scope verification.
- The upstream is exact-path HTTPS, loop-protected, JSON-only, limited to 1 MiB, redirect-denied, and bounded by the existing long-running MCP timeout.

## Rejected paths

- Treating the empty Northflank registry as proof that no device existed.
- Recreating the connector or changing its public URL/audience.
- Restoring retired Render services.
- Publishing the unauthenticated relay directly.
- Claiming independent Veritas or an external OAuth-client pass without execution evidence.

## Evidence state

| Evidence | Actual outcome |
| --- | --- |
| Focused managed-forwarding tests | 11 passed |
| Full MCP suite | 213 passed; 0 failed; 0 skipped |
| Diff hygiene | `git diff --check` exit 0 |
| Northflank deployment | commit `b340ee8`; service `Running`; 1/1 instance |
| Public `/healthz` | `RUNNING`; `SOVEREIGN_RUNTIME_UPSTREAM`; `UPSTREAM_RUNTIME_BOUND`; `SCOPE_AND_DEVICE_GATED` |
| Public `/readyz` | HTTP 200 |
| OAuth protected-resource metadata | HTTP 200; established Funnel resource and Zitadel issuer |
| Negative authentication control | unauthenticated `POST /mcp` returned HTTP 401 |
| Sovereign registry | one device: `pc-primary`, `online=true`, `WSS_RELAY` |
| Real device command | `device_health`: Windows, `ONLINE`, relay `ACTIVE`; receipt `rcpt-1796103292091` |
| Formula | canonical v1 health diagnostics passed; task Formula evaluation `NOT_EXECUTED` |
| Independent Veritas | `NOT_EXECUTED` |
| External OAuth-client MCP call | `NOT_EXECUTED` in this Codex session |

## Exact remaining boundary

The server and device path is repaired and live. The remaining acceptance evidence belongs to an enrolled external client's private OAuth session. This Codex session did not possess or extract that bearer token and therefore did not manufacture a public authenticated call. Failure at that final client test should now be diagnosed as client enrollment, consent, token audience, or scope state—not as an empty registry or dead device route.

## 2026-11-30T23:45:04-06:00 durable OAuth continuation

Creator-supplied Zitadel screenshots resolved the remaining client-lifetime question without further discovery:

- The VS Code / Copilot application is an active PKCE authorization-code client with the registered loopback redirect `http://127.0.0.1:33418/`; its **Refresh Token** grant is visibly disabled.
- The Gemini Device Bridge application is an active PKCE authorization-code client with its local and Google MCP redirects; its **Refresh Token** grant is visibly disabled.
- The ChatGPT application is active, produces JWT access tokens with project roles, and has the registered ChatGPT connector redirects.
- The LeeWay MCP project returns user roles, restricts authentication to authorized users/organizations, and assigns the owner `device.discovery.read` plus `device.bridge.execute` among its governed roles.

The permanent repair mechanism is refresh-token rotation, not a non-expiring bearer token. `scripts/Invoke-LeeWayDeviceBridge.ps1` now:

1. uses the already registered VS Code PKCE client and loopback callback;
2. requests `offline_access`, the LeeWay project audience, and project roles;
3. encrypts the refresh credential with Windows DPAPI for the current owner account;
4. rotates and replaces the refresh credential on renewal;
5. discovers the managed MCP resource and issuer rather than trusting the stale retired Render environment value; and
6. executes a bounded `device_health` probe without printing bearer or refresh credentials.

Source qualification completed:

- PowerShell parser: `PASS`.
- Live `-ValidateOnly`: `CONFIGURATION_VALID` for Northflank endpoint, sovereign Funnel resource, Zitadel issuer, PKCE client, and exact loopback redirect.
- `git diff --check`: exit `0`.

The remote client setting still requires enabling **Refresh Token** for the registered applications and reconnecting each external client once. That cloud identity-policy mutation was not performed without the required action-time confirmation. Until then, the script fails closed with `OAUTH_REFRESH_TOKEN_NOT_ISSUED_ENABLE_REFRESH_TOKEN_IN_ZITADEL_AND_RECONNECT` instead of pretending that a short access token is permanent.

## 2026-11-30T23:51:04-06:00 device-independent control-plane correction

Creator-provided Formula/GPU, Cognitive Compute, Engineering Loop, and Master Tablet architecture diagrams exposed a dependency inversion in commit `b340ee8`: managed `/readyz` and all managed MCP messages depended on the Windows sovereign upstream. That preserved genuine device execution but incorrectly allowed an optional worker/device adapter to control Bridge availability.

The architectural rule is now explicit:

- Formula/governance, identity, MCP initialization, tool publication, operating contract, registry semantics, and Bridge readiness are continuously available control-plane functions.
- Windows, GPU, tablet, phone, and other device runtimes are optional execution adapters/workers.
- Zero registered or online devices is a valid operational Bridge state.
- Device absence may fail only the targeted device operation; it must not fail Bridge startup, readiness, authentication, initialization, or tool discovery.

The managed host was corrected accordingly:

1. `/healthz` and `/readyz` report `controlPlane=READY` and `deviceDependency=OPTIONAL`.
2. `/readyz` no longer probes or depends upon the Windows/Funnel upstream.
3. MCP initialization, notifications, tool listing, and `leeway_operating_contract` stay on the managed control plane.
4. Device-targeted tool calls use the authenticated sovereign adapter when reachable.
5. An unreachable or 5xx device adapter falls back to the canonical local Bridge response, preserving an honest zero/offline-device result rather than returning a gateway outage.
6. Owner, issuer, audience, host, body-size, content-type, and per-device execution gates remain unchanged.

Qualification evidence:

- Focused managed tests: 12 passed, 0 failed.
- Full MCP suite: 214 passed, 0 failed, 0 skipped.
- Negative Windows-offline fixture: MCP initialization remained HTTP 200, the device call returned the local offline result, and `/readyz` remained HTTP 200.
- `git diff --check`: exit 0.
- Live deployment and a controlled live upstream-outage test remain the next gates; source tests are not represented as production evidence.

## 2026-11-30T23:55:21-06:00 live device-independence evidence

Northflank deployed correction commit `db7e123fcb8abeebc854d5155c2f6444ae137ccf`. A controlled production-boundary test then stopped the scheduled Windows ingress and terminated only the verified `node.exe` listener whose command line ended in `start-local-zitadel-relay-ingress.mjs`.

Observed during the genuine upstream outage:

- loopback ingress `127.0.0.1:4271` was stopped;
- Tailscale Funnel `/readyz` returned HTTP 502, proving the Windows adapter path was unavailable;
- managed `/readyz` remained HTTP 200 with `status=READY`, `controlPlane=READY`, `deviceDependency=OPTIONAL`, and `deviceReachability=NOT_REQUIRED_FOR_READINESS`;
- managed `/healthz` remained `RUNNING`;
- an unauthenticated managed MCP initialize remained fail-closed with HTTP 401.

The Windows ingress scheduled task was then restarted. Loopback and Funnel `/readyz` returned HTTP 200, the task state returned to `Running`, and a real `device_health` call again reported `pc-primary` as `ONLINE` with relay `ACTIVE` and receipt `rcpt-1796104514804`.

This verifies the intended dependency direction at the tested boundary: the managed Bridge control plane remains online without Windows; Windows reconnects as an optional execution adapter. It does not constitute Formula execution or independent Veritas acceptance.

