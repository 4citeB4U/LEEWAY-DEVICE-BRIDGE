/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.RUNTIME.REPLAY.PERSISTENCE.TEST
TAG: LEEWAY.EXISTING.PROVIDER.PROCESS.QUALIFICATION
WHAT: Verify canonical persistent replay behavior.
WHY: Prevent duplicate dispatch after process restart.
AUTHORITY: Isolated engineering qualification.
*/

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  mkdtempSync,
  rmSync
} from 'node:fs';

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { WebSocket } from 'ws';

import {
  ConsentReplayGuard
} from '../../operator/trusted-issuer-registry.mjs';

import {
  createManagedRelayComposition
} from '../../operator/hosting/managed-relay-composition.mjs';

const providerUrl = new URL(
  '../../operator/trusted-issuer-registry.mjs',
  import.meta.url
).href;

function isolatedLedger(t) {
  const directory = mkdtempSync(
    join(tmpdir(), 'leeway-replay-qualification-')
  );

  t.after(() => rmSync(directory, {
    recursive: true,
    force: true
  }));

  return join(directory, 'replay.json');
}

function consumeInSeparateProcess(
  stateFilePath,
  key,
  expiresAt
) {
  const program = `
    import { ConsentReplayGuard } from
      ${JSON.stringify(providerUrl)};

    const guard = new ConsentReplayGuard({
      stateFilePath: process.argv[1]
    });

    const consumed = guard.consume(
      process.argv[2],
      Number(process.argv[3])
    );

    console.log(
      'LEEWAY_REPLAY_RESULT=' +
      String(consumed === true)
    );
  `;

  const child = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      program,
      stateFilePath,
      key,
      String(expiresAt)
    ],
    {
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true
    }
  );

  assert.equal(
    child.status,
    0,
    child.stderr || String(child.error || '')
  );

  const result = child.stdout.match(
    /LEEWAY_REPLAY_RESULT=(true|false)/
  );

  assert.ok(result, 'PROVIDER_RESULT_MISSING');

  return result[1] === 'true';
}

test('canonical replay provider retains nonce across independent processes',
t => {
  const ledger = isolatedLedger(t);

  const key = 'leeway-process-qualification-001';
  const expiresAt = Date.now() + 60000;

  assert.equal(
    consumeInSeparateProcess(
      ledger, key, expiresAt
    ),
    true
  );

  assert.equal(
    consumeInSeparateProcess(
      ledger, key, expiresAt
    ),
    false
  );

  assert.equal(
    consumeInSeparateProcess(
      ledger,
      'leeway-process-qualification-002',
      expiresAt
    ),
    true
  );
});

test('canonical provider preserves replay denial across new instances',
t => {
  const ledger = isolatedLedger(t);

  const key = 'leeway-instance-qualification';
  const expiresAt = Date.now() + 60000;

  const first = new ConsentReplayGuard({
    stateFilePath: ledger
  });

  assert.equal(
    first.consume(key, expiresAt),
    true
  );

  const second = new ConsentReplayGuard({
    stateFilePath: ledger
  });

  assert.equal(
    second.consume(key, expiresAt),
    false
  );
});

test('managed gateway honors replay state persisted by separate process',
async t => {
  const ledger = isolatedLedger(t);

  const deviceId = 'persistent-replay-fixture';
  const token = 'isolated-test-credential';
  const commandId = 'persisted-command-fixture';

  const replayKey =
    'leeway-relay-command-v1:' +
    createHash('sha256')
      .update(JSON.stringify([
        deviceId,
        commandId
      ]))
      .digest('hex');

  const expiresAt = Date.now() + 45000;

  assert.equal(
    consumeInSeparateProcess(
      ledger, replayKey, expiresAt
    ),
    true
  );

  const replayGuard = new ConsentReplayGuard({
    stateFilePath: ledger
  });

  const { server, relay } =
    createManagedRelayComposition({
      env: {},
      deviceRegistry: new Map([
        [deviceId, { platform: 'android' }]
      ]),
      verifyTransportCredential(candidate) {
        return candidate.token === token;
      },
      authorizeCommand() {
        return {
          authorized: true,
          expiresAt
        };
      },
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

  async function request(ws, message) {
    const reply = once(ws, 'message');

    ws.send(JSON.stringify(message));

    const [raw] = await reply;

    return JSON.parse(raw.toString());
  }

  async function connect(role) {
    const ws = new WebSocket(
      `ws://127.0.0.1:${server.address().port}/api/device-relay`
    );

    await once(ws, 'open');

    const result = await request(ws, {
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

  const result = await request(client, {
    type: 'command',
    id: commandId,
    capability: 'device.info',
    arguments: {}
  });

  assert.equal(
    result.error,
    'COMMAND_REPLAY_OR_GUARD_DENIAL'
  );

  assert.equal(
    relay.rooms.get(deviceId).pending.size,
    0
  );

  // Confirm that a distinct, newly admitted command
  // can still reach the synthetic target.

  const freshClient = await connect('client');
  const incoming = once(phone, 'message');

  freshClient.send(JSON.stringify({
    type: 'command',
    id: 'new-persistent-command-fixture',
    capability: 'device.info',
    arguments: {}
  }));

  const [raw] = await incoming;
  const command = JSON.parse(raw.toString());

  assert.equal(
    command.id,
    'new-persistent-command-fixture'
  );

  assert.equal(
    command.capability,
    'device.info'
  );
});