/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.MANAGED.RELAY.SECURITY.TEST
TAG: LEEWAY.SESSION.REVOCATION.QUALIFICATION
AUTHORITY: Synthetic engineering fixtures only.
*/

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';

import {
  createManagedRelayComposition
} from '../../operator/hosting/managed-relay-composition.mjs';

const deviceId = 'android-security-fixture';
const token = 'isolated-fixture-credential';

async function setup(t, authorizeCommand) {
  const deviceRegistry = new Map([
    [deviceId, { platform: 'android' }]
  ]);

  const { server, relay } =
    createManagedRelayComposition({
      env: {},
      deviceRegistry,
      verifyTransportCredential(candidate) {
        return candidate.token === token;
      },
      authorizeCommand
    });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  t.after(async () => {
    for (const ws of relay.wss.clients) {
      ws.terminate();
    }

    relay.wss.close();

    await new Promise(resolve =>
      server.close(resolve)
    );
  });

  async function connect(role) {
    const ws = new WebSocket(
      `ws://127.0.0.1:${server.address().port}/api/device-relay`
    );

    await once(ws, 'open');

    const reply = once(ws, 'message');

    ws.send(JSON.stringify({
      type: 'hello',
      role,
      deviceId,
      token
    }));

    const [raw] = await reply;

    assert.equal(
      JSON.parse(raw.toString()).type,
      'hello-ack'
    );

    return ws;
  }

  return { deviceRegistry, relay, connect };
}

function command(id) {
  return {
    type: 'command',
    id,
    capability: 'device.info',
    arguments: {}
  };
}

async function sendAndReceive(ws, message) {
  const reply = once(ws, 'message');
  ws.send(JSON.stringify(message));
  const [raw] = await reply;
  return JSON.parse(raw.toString());
}

test('active session loses admission after registry removal',
async t => {
  const context = await setup(t);
  const phone = await context.connect('phone');

  context.deviceRegistry.delete(deviceId);

  const result = await sendAndReceive(
    phone, { type: 'ping' }
  );

  assert.equal(
    result.error,
    'SESSION_ADMISSION_REVOKED'
  );
});

test('managed commands require trusted command admission',
async t => {
  const context = await setup(t);

  await context.connect('phone');
  const client = await context.connect('client');

  const result = await sendAndReceive(
    client, command('fixture-command-1')
  );

  assert.equal(
    result.error,
    'TRUSTED_COMMAND_ADMISSION_REQUIRED'
  );
});

test('trusted command provider receives exact dispatch context',
async t => {
  const decisions = [];

  const context = await setup(t, candidate => {
    decisions.push(candidate);
    return false;
  });

  await context.connect('phone');
  const client = await context.connect('client');

  await sendAndReceive(
    client, command('fixture-command-2')
  );

  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].deviceId, deviceId);
  assert.equal(decisions[0].role, 'client');
  assert.equal(
    decisions[0].commandId, 'fixture-command-2'
  );
  assert.equal(
    decisions[0].capability, 'device.info'
  );
  assert.deepEqual(decisions[0].arguments, {});
  assert.equal(
    typeof decisions[0].sessionId, 'string'
  );
});

test('provider exception cannot authorize dispatch',
async t => {
  const context = await setup(t, () => {
    throw new Error('FIXTURE_PROVIDER_FAILURE');
  });

  await context.connect('phone');
  const client = await context.connect('client');

  const result = await sendAndReceive(
    client, command('fixture-command-3')
  );

  assert.equal(
    result.error,
    'TRUSTED_COMMAND_ADMISSION_REQUIRED'
  );
});

test('authorized synthetic command completes round trip',
async t => {
  const context = await setup(t, candidate =>
    candidate.capability === 'device.info'
  );

  const phone = await context.connect('phone');
  const client = await context.connect('client');

  const incoming = once(phone, 'message');

  client.send(JSON.stringify(
    command('authorized-fixture-command')
  ));

  const [raw] = await incoming;
  const received = JSON.parse(raw.toString());

  assert.equal(
    received.id,
    'authorized-fixture-command'
  );

  assert.equal(received.capability, 'device.info');

  const reply = once(client, 'message');

  phone.send(JSON.stringify({
    type: 'result',
    id: received.id,
    capability: received.capability,
    ok: true,
    result: { fixture: true }
  }));

  const [resultRaw] = await reply;
  const result = JSON.parse(resultRaw.toString());

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.result,
    { fixture: true }
  );
});

test('pending command limit prevents unbounded queue growth',
async t => {
  const context = await setup(t, () => true);

  const phone = await context.connect('phone');
  const client = await context.connect('client');

  for (let i = 0; i < 64; i++) {
    const received = once(phone, 'message');

    client.send(JSON.stringify(
      command(`pending-fixture-${i}`)
    ));

    await received;
  }

  assert.equal(
    context.relay.rooms.get(deviceId).pending.size,
    64
  );

  const result = await sendAndReceive(
    client, command('overflow-fixture')
  );

  assert.equal(
    result.error,
    'PENDING_COMMAND_LIMIT'
  );
});