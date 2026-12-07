/* LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE_BRIDGE.BROWSER_EXTENSION.SECURITY_ADAPTER
TAG: LEEWAY.EXTENSION.V2.SESSION.SECURITY
WHAT = Validate bounded browser-session metadata at the extension boundary.
WHY = Treat local storage as recoverable metadata, never as owner authority.
AUTHORITY = Existing authenticated Runtime/Device Bridge and Formula-governed admission.
*/
(function (scope) {
  'use strict';
  const ACTIONS = Object.freeze(['navigate','bookmark','capture_visible','read_selection','read_page','click_visible','read_element','scroll_viewport','open_tab']);
  const TTL_MS = 12 * 60 * 60 * 1000;
  const MAX_CONCURRENT = 4;
  const MAX_REPLAY_ENTRIES = 512;
  const ID = /^[A-Za-z0-9._:-]{1,128}$/;
  const ACTION = new Set(ACTIONS);
  const field = (value, name) => { if (!ID.test(String(value || ''))) throw new Error(`AUTHORITY_${name.toUpperCase()}_REQUIRED`); return String(value); };
  function authorityBinding(session) {
    if (!session || typeof session !== 'object') throw new Error('NATIVE_AUTHORITY_REQUIRED');
    return Object.freeze({
      ownerSubject: field(session.ownerSubject, 'owner_subject'),
      tenantId: field(session.tenantId, 'tenant_id'),
      browserInstanceId: field(session.browserInstanceId, 'browser_instance_id'),
      deviceId: field(session.deviceId, 'device_id'),
      sessionId: field(session.sessionId, 'session_id')
    });
  }
  function makeLease(binding, now = Date.now(), scope = ACTIONS) {
    const allowed = [...new Set(Array.isArray(scope) ? scope : [])].filter(action => ACTION.has(action));
    if (!allowed.length) throw new Error('APPROVAL_SCOPE_EMPTY');
    return Object.freeze({ version: 1, approvedAt: now, expiresAt: now + TTL_MS, scope: allowed.sort(),
      ownerSubject: binding.ownerSubject, tenantId: binding.tenantId, browserInstanceId: binding.browserInstanceId,
      deviceId: binding.deviceId, authority: 'OWNER_APPROVED_EXTENSION_SESSION' });
  }
  function validateLease(lease, binding, now = Date.now()) {
    if (!lease || lease.version !== 1 || lease.authority !== 'OWNER_APPROVED_EXTENSION_SESSION') throw new Error('BROWSER_SESSION_METADATA_INVALID');
    if (!Number.isSafeInteger(lease.approvedAt) || !Number.isSafeInteger(lease.expiresAt) || lease.expiresAt <= now || lease.expiresAt - lease.approvedAt > TTL_MS) throw new Error('BROWSER_SESSION_EXPIRED');
    for (const key of ['ownerSubject','tenantId','browserInstanceId','deviceId']) if (lease[key] !== binding[key]) throw new Error('BROWSER_SESSION_BINDING_MISMATCH');
    if (!Array.isArray(lease.scope) || !lease.scope.length || lease.scope.some(action => !ACTION.has(action))) throw new Error('BROWSER_SESSION_SCOPE_EXPANSION');
    return true;
  }
  function admit({ lease, binding, action, operationId, replay = [], active = 0, now = Date.now() } = {}) {
    validateLease(lease, binding, now);
    if (!ACTION.has(action) || !lease.scope.includes(action)) throw new Error('BROWSER_ACTION_NOT_ADMITTED');
    if (!ID.test(String(operationId || ''))) throw new Error('OPERATION_ID_REQUIRED');
    if (replay.includes(operationId)) throw new Error('OPERATION_REPLAY_REJECTED');
    if (!Number.isInteger(active) || active >= MAX_CONCURRENT) throw new Error('CONCURRENT_OPERATION_LIMIT');
    const next = [...replay, operationId].slice(-MAX_REPLAY_ENTRIES);
    return Object.freeze({ operationId, tenantId: binding.tenantId, deviceId: binding.deviceId, nextReplay: next, maxConcurrent: MAX_CONCURRENT });
  }
  scope.LeewaySessionSecurity = Object.freeze({ ACTIONS, TTL_MS, MAX_CONCURRENT, MAX_REPLAY_ENTRIES, authorityBinding, makeLease, validateLease, admit });
})(typeof globalThis !== 'undefined' ? globalThis : this);
