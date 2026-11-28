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

function fixtureReplayGuard() {
  const consumed = new Set();

  return {
    consume(key, expiresAt) {
      if (!Number.isSafeInteger(expiresAt) ||
          expiresAt <= Date.now() ||
          consumed.has(key)) {
        return false;
      }

      consumed.add(key);
      return true;
    }
  };
}

function fixtureAdmission(value) {
  if (value !== true) return value;

  return {
    authorized: true,
    expiresAt: Date.now() + 30_000
  };
}

async function setup(
  t,
  authorizeCommand,
  replayGuard = fixtureReplayGuard(),
  normalizeAdmission = true
) {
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
      authorizeCommand:
        typeof authorizeCommand === 'function'
          ? candidate => {
              const decision = authorizeCommand(candidate);
              return normalizeAdmission
                ? fixtureAdmission(decision)
                : decision;
            }
          : undefined,
      replayGuard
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

test('revoked recipient cannot receive an in-flight result',
async t => {
  let revokedRole = null;

  const registry = new Map([
    [deviceId, { platform: 'android' }]
  ]);

  const { server, relay } =
    createManagedRelayComposition({
      env: {},
      deviceRegistry: registry,
      verifyTransportCredential(candidate) {
        return candidate.token === token &&
          candidate.role !== revokedRole;
      },
      authorizeCommand: () => fixtureAdmission(true),
      replayGuard: fixtureReplayGuard()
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

    const result = await sendAndReceive(ws, {
      type: 'hello',
      role,
      deviceId,
      token
    });

    assert.equal(result.type, 'hello-ack');

    return ws;
  }

  const phone = await connect('phone');
  const client = await connect('client');

  const incoming = once(phone, 'message');

  client.send(JSON.stringify(
    command('recipient-revocation-fixture')
  ));

  await incoming;

  revokedRole = 'client';

  const response = once(client, 'message');

  phone.send(JSON.stringify({
    type: 'result',
    id: 'recipient-revocation-fixture',
    capability: 'device.info',
    ok: true,
    result: { fixture: true }
  }));

  const [raw] = await response;
  const result = JSON.parse(raw.toString());

  assert.equal(
    result.error,
    'SESSION_ADMISSION_REVOKED'
  );

  assert.notEqual(result.type, 'result');
});


test('replacement phone cannot complete prior session command',
async t => {

  const context = await setup(t, () => true);

  const originalPhone = await context.connect('phone');
  const client = await context.connect('client');

  const incoming = once(originalPhone, 'message');

  client.send(JSON.stringify(
    command('replacement-session-fixture')
  ));

  await incoming;

  const oldClosed = once(originalPhone, 'close');

  const replacementPhone =
    await context.connect('phone');

  await oldClosed;

  const result = await sendAndReceive(
    replacementPhone,
    {
      type: 'result',
      id: 'replacement-session-fixture',
      capability: 'device.info',
      ok: true,
      result: { fixture: true }
    }
  );

  assert.equal(
    result.error,
    'UNKNOWN_COMMAND_ID'
  );
});


test('disconnected target removes pending command',
async t => {

  const context = await setup(t, () => true);

  const phone = await context.connect('phone');
  const client = await context.connect('client');

  const received = once(phone, 'message');

  client.send(JSON.stringify(
    command('disconnect-fixture')
  ));

  await received;

  const room = context.relay.rooms.get(deviceId);

  assert.equal(room.pending.size, 1);

  const serverSocket = room.phone.ws;
  const serverClosed = once(serverSocket, 'close');
  const clientClosed = once(phone, 'close');

  phone.close();

  await Promise.all([
    serverClosed,
    clientClosed
  ]);

  assert.equal(room.pending.size, 0);
  assert.equal(
    room.completed.has('disconnect-fixture'),
    true
  );
});


test('replaced client connection is closed',
async t => {

  const context = await setup(t, () => true);

  await context.connect('phone');

  const oldClient = await context.connect('client');
  const closed = once(oldClient, 'close');

  const newClient = await context.connect('client');

  const [code, reason] = await closed;

  assert.equal(code, 4001);

  assert.equal(
    reason.toString(),
    'REPLACED_BY_RECONNECT'
  );

  const pong = await sendAndReceive(
    newClient, { type: 'ping' }
  );

  assert.equal(pong.type, 'pong');
});


async function expectReplayDenial(
  t, provider, guard, expected, normalize = true
) {
  const context = await setup(
    t, provider, guard, normalize
  );

  await context.connect('phone');
  const client = await context.connect('client');

  const result = await sendAndReceive(
    client, command('replay-denial-fixture')
  );

  assert.equal(result.error, expected);
}

test('managed dispatch requires trusted replay guard', async t => {
  await expectReplayDenial(
    t, () => true, null,
    'TRUSTED_REPLAY_GUARD_REQUIRED'
  );
});

test('expired admission is rejected', async t => {
  await expectReplayDenial(
    t,
    () => ({
      authorized: true,
      expiresAt: Date.now() - 1000
    }),
    fixtureReplayGuard(),
    'COMMAND_ADMISSION_EXPIRY_INVALID'
  );
});

test('excessive admission lifetime is rejected', async t => {
  await expectReplayDenial(
    t,
    () => ({
      authorized: true,
      expiresAt: Date.now() + 120_000
    }),
    fixtureReplayGuard(),
    'COMMAND_ADMISSION_EXPIRY_INVALID'
  );
});

test('bare boolean cannot authorize managed dispatch', async t => {
  await expectReplayDenial(
    t,
    () => true,
    fixtureReplayGuard(),
    'TRUSTED_COMMAND_ADMISSION_REQUIRED',
    false
  );
});

test('shared guard rejects command across gateways', async t => {
  const guard = fixtureReplayGuard();

  const first = await setup(t, () => true, guard);

  const phone = await first.connect('phone');
  const client = await first.connect('client');

  const received = once(phone, 'message');

  client.send(JSON.stringify(
    command('cross-gateway-replay-fixture')
  ));

  const [raw] = await received;

  assert.equal(
    JSON.parse(raw.toString()).id,
    'cross-gateway-replay-fixture'
  );

  const second = await setup(t, () => true, guard);

  await second.connect('phone');

  const secondClient = await second.connect('client');

  const result = await sendAndReceive(
    secondClient,
    command('cross-gateway-replay-fixture')
  );

  assert.equal(
    result.error,
    'COMMAND_REPLAY_OR_GUARD_DENIAL'
  );
});

test('replay provider exception denies dispatch', async t => {
  await expectReplayDenial(
    t,
    () => true,
    {
      consume() {
        throw new Error('FIXTURE_GUARD_FAILURE');
      }
    },
    'COMMAND_REPLAY_OR_GUARD_DENIAL'
  );
});
