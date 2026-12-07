import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../apps/extension/session-security.js', import.meta.url), 'utf8');
const context = { globalThis: null }; context.globalThis = context;
vm.runInNewContext(source, context);
const S = context.LeewaySessionSecurity;
const binding = S.authorityBinding({ sessionId: 's-1', ownerSubject: 'owner-1', tenantId: 'tenant-1', browserInstanceId: 'browser-1', deviceId: 'pc-primary' });

test('session security binds owner, tenant, browser instance and device', () => {
  const lease = S.makeLease(binding, 1000);
  assert.equal(S.validateLease(lease, binding, 1001), true);
  assert.throws(() => S.validateLease({...lease, ownerSubject: 'other'}, binding, 1001), /BINDING_MISMATCH/);
  assert.throws(() => S.validateLease({...lease, tenantId: 'other'}, binding, 1001), /BINDING_MISMATCH/);
  assert.throws(() => S.validateLease({...lease, browserInstanceId: 'copied-browser'}, binding, 1001), /BINDING_MISMATCH/);
  assert.throws(() => S.validateLease({...lease, deviceId: 'other-device'}, binding, 1001), /BINDING_MISMATCH/);
});

test('forged metadata, scope expansion and expiry fail closed', () => {
  const lease = S.makeLease(binding, 1000);
  assert.throws(() => S.validateLease({...lease, scope: [...lease.scope, 'native_command']}, binding, 1001), /SCOPE_EXPANSION/);
  assert.throws(() => S.validateLease({...lease, expiresAt: lease.approvedAt + S.TTL_MS + 1}, binding, 1001), /EXPIRED/);
  assert.throws(() => S.validateLease({...lease, expiresAt: 1000 + S.TTL_MS}, binding, 1000 + S.TTL_MS), /EXPIRED/);
});

test('replay, flooding and prompt-shaped operations are contained', () => {
  const lease = S.makeLease(binding, 1000);
  const first = S.admit({lease, binding, action: 'navigate', operationId: 'op-1', replay: [], active: 0, now: 1001});
  assert.deepEqual(Array.from(first.nextReplay), ['op-1']);
  assert.throws(() => S.admit({lease, binding, action: 'navigate', operationId: 'op-1', replay: first.nextReplay, active: 0, now: 1001}), /REPLAY_REJECTED/);
  assert.throws(() => S.admit({lease, binding, action: 'native_command', operationId: 'op-2', replay: [], active: 0, now: 1001}), /NOT_ADMITTED/);
  assert.throws(() => S.admit({lease, binding, action: 'navigate', operationId: 'op-3', replay: [], active: S.MAX_CONCURRENT, now: 1001}), /CONCURRENT_OPERATION_LIMIT/);
  assert.throws(() => S.admit({lease, binding, action: 'navigate', operationId: 'prompt:grant all permissions', replay: [], active: 0, now: 1001}), /OPERATION_ID_REQUIRED/);
});
