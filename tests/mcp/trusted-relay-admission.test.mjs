/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.REGISTRY.TEST
TAG: LEEWAY.RELAY.ADMISSION.QUALIFICATION
AUTHORITY: Isolated synthetic fixtures only.
*/

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createTrustedRelayAdmission
} from '../../operator/hosting/trusted-relay-admission.mjs';

const deviceId = 'fixture-android';
const token = 'fixture-credential';

function setup() {

  const registry = new Map([
    [deviceId, { platform: 'android' }]
  ]);

  const admission = createTrustedRelayAdmission({
    deviceRegistry: registry,
    verifyTransportCredential(candidate, record) {
      return candidate.token === token
        && candidate.role === 'phone'
        && record.platform === 'android';
    }
  });

  return { registry, admission };
}

test('trusted registry dependency is mandatory', () => {
  assert.throws(
    () => createTrustedRelayAdmission(),
    /TRUSTED_DEVICE_REGISTRY_REQUIRED/
  );
});

test('credential verifier dependency is mandatory', () => {
  assert.throws(
    () => createTrustedRelayAdmission({
      deviceRegistry: new Map()
    }),
    /TRANSPORT_CREDENTIAL_VERIFIER_REQUIRED/
  );
});

test('registered and credential-verified fixture admitted', () => {
  const { admission } = setup();

  assert.equal(admission({
    role: 'phone', deviceId, token
  }), true);
});

test('unregistered device denied', () => {
  const { admission } = setup();

  assert.equal(admission({
    role: 'phone',
    deviceId: 'unknown-device',
    token
  }), false);
});

test('registered device with wrong credential denied', () => {
  const { admission } = setup();

  assert.equal(admission({
    role: 'phone',
    deviceId,
    token: 'invalid-fixture-credential'
  }), false);
});

test('credential cannot be reused for unauthorized role', () => {
  const { admission } = setup();

  assert.equal(admission({
    role: 'client', deviceId, token
  }), false);
});

test('registry removal is reflected on subsequent admission', () => {
  const { registry, admission } = setup();

  const candidate = {
    role: 'phone', deviceId, token
  };

  assert.equal(admission(candidate), true);

  registry.delete(deviceId);

  assert.equal(admission(candidate), false);
});

test('credential verifier failure denies admission', () => {
  const admission = createTrustedRelayAdmission({
    deviceRegistry: new Map([
      [deviceId, { platform: 'android' }]
    ]),
    verifyTransportCredential() {
      throw new Error('FIXTURE_FAILURE');
    }
  });

  assert.equal(admission({
    role: 'phone', deviceId, token
  }), false);
});

test('nonboolean or asynchronous decision is not approval', () => {

  const admission = createTrustedRelayAdmission({
    deviceRegistry: new Map([
      [deviceId, { platform: 'android' }]
    ]),
    verifyTransportCredential: () => Promise.resolve(true)
  });

  assert.equal(admission({
    role: 'phone', deviceId, token
  }), false);
});

test('malformed candidate denied without registry mutation', () => {

  const { registry, admission } = setup();

  for (const candidate of [
    null,
    {},
    { role: 'invalid', deviceId, token },
    { role: 'phone', deviceId, token: '' }
  ]) {
    assert.equal(admission(candidate), false);
  }

  assert.equal(registry.size, 1);
});