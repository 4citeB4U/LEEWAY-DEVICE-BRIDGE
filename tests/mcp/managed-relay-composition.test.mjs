/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.MANAGED.TEST
TAG: LEEWAY.INTEGRATED.TRANSPORT.QUALIFICATION
AUTHORITY: Isolated engineering fixtures only.
*/

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';

import {
  createManagedRelayComposition
} from '../../operator/hosting/managed-relay-composition.mjs';

const ID = 'android-qualification-fixture';
const TOKEN = 'isolated-qualification-fixture';

test('managed composition requires host dependencies', () => {

  assert.throws(
    () => createManagedRelayComposition({ env: {} }),
    /TRUSTED_DEVICE_REGISTRY_REQUIRED/
  );

  assert.throws(
    () => createManagedRelayComposition({
      env: {},
      deviceRegistry: new Map()
    }),
    /TRANSPORT_CREDENTIAL_VERIFIER_REQUIRED/
  );
});

test('integrated gateway admits only verified registered devices',
async t => {

  const deviceRegistry = new Map([
    [ID, { platform: 'android' }]
  ]);

  const composition = createManagedRelayComposition({
    env: {},
    deviceRegistry,
    verifyTransportCredential(candidate, record) {
      return candidate.token === TOKEN
        && candidate.role === 'phone'
        && record.platform === 'android';
    }
  });

  const { server, relay } = composition;

  server.listen(0, '127.0.0.1');

  await once(server, 'listening');

  t.after(async () => {
    for (const ws of relay.wss.clients) {
      ws.terminate();
    }

    relay.wss.close();

    await new Promise(resolve => server.close(resolve));
  });

  assert.equal(relay.server, server);
  assert.equal(composition.authority, 'TRANSPORT_ONLY');

  const port = server.address().port;

  const health = await fetch(
    `http://127.0.0.1:${port}/healthz`
  );

  assert.equal(health.status, 200);

  async function attempt(deviceId, token) {

    const ws = new WebSocket(
      `ws://127.0.0.1:${port}/api/device-relay`
    );

    await once(ws, 'open');

    const reply = once(ws, 'message');
    const closed = once(ws, 'close');

    ws.send(JSON.stringify({
      type: 'hello',
      role: 'phone',
      deviceId,
      token
    }));

    const [raw] = await reply;
    const result = JSON.parse(raw.toString());

    if (result.type === 'hello-ack') {
      ws.close();
    }

    await closed;

    return result;
  }

  assert.equal(
    (await attempt('unknown-device', TOKEN)).error,
    'TRUSTED_ENROLLMENT_REQUIRED'
  );

  assert.equal(
    (await attempt(ID, 'wrong-token')).error,
    'TRUSTED_ENROLLMENT_REQUIRED'
  );

  assert.equal(
    (await attempt(ID, TOKEN)).type,
    'hello-ack'
  );

  deviceRegistry.delete(ID);

  assert.equal(
    (await attempt(ID, TOKEN)).error,
    'TRUSTED_ENROLLMENT_REQUIRED'
  );
});