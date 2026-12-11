/* LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.IDENTITY.TEST
TAG: LEEWAY.UNIVERSAL.OIDC.STARTUP.GUARDS.TEST
WHO: LeeWay Industries
WHAT: Confirm universal OIDC host cannot bind to public interface or privileged port
WHEN: 2026-10-26
WHERE: tests/mcp/universal-oidc-startup.test.mjs
WHY: Preserve authenticated loopback host boundary before resolving device configuration
HOW: Node test; no credentials, database or live device access
AUTHORITY: Unit guard only
LICENSE: MIT
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import {startUniversalOidcMcp} from '../../operator/identity/start-universal-oidc-mcp.mjs';
test('public interface refused before any Bridge provider composition',async()=>{
 await assert.rejects(startUniversalOidcMcp({host:'0.0.0.0',port:4272}),/PUBLIC_HTTP_BIND_DENIED/);
});
test('invalid port refused before any Bridge provider composition',async()=>{
 await assert.rejects(startUniversalOidcMcp({port:80}),/MCP_PORT_INVALID/);
});
