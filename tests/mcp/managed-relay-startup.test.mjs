/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.MANAGED.STARTUP.QUALIFICATION
TAG: LEEWAY.TRUSTED.HOST.BINDING.TEST
AUTHORITY: Synthetic engineering fixtures only.
*/

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { WebSocket } from 'ws';

import {
  startPublicMcpIngress
} from '../../operator/hosting/start-public-mcp-ingress.mjs';

async function availablePort() {
  const probe = createServer();

  probe.listen(0, '127.0.0.1');

  await once(probe, 'listening');

  const port = probe.address().port;

  await new Promise(resolve => probe.close(resolve));

  return String(port);
}

test('startup rejects incomplete trusted providers', async () => {

  const PORT = await availablePort();

  await assert.rejects(
    startPublicMcpIngress({
      env: { PORT },
      trustedRelayProviders: {},
      log() {}
    }),
    /TRUSTED_DEVICE_REGISTRY_REQUIRED/
  );
});

test('canonical startup preserves default gateway behavior',
async t => {

  const PORT = await availablePort();

  const server = await startPublicMcpIngress({
    env: { PORT },
    log() {}
  });

  t.after(() =>
    new Promise(resolve => server.close(resolve))
  );

  assert.equal(server.listenerCount('upgrade'), 0);

  const response = await fetch(
    `http://127.0.0.1:${PORT}/healthz`
  );

  assert.equal(response.status, 200);
});

test('canonical startup composes injected trusted relay providers',
async t => {

  const PORT = await availablePort();

  const id = 'startup-test-fixture';
  const token = 'startup-fixture-credential';

  const server = await startPublicMcpIngress({
    env: { PORT },
    log() {},
    trustedRelayProviders: {
      deviceRegistry: new Map([
        [id, { platform: 'android' }]
      ]),
      verifyTransportCredential(candidate, record) {
        return candidate.role === 'phone'
          && candidate.token === token
          && record.platform === 'android';
      }
    }
  });

  const ws = new WebSocket(
    `ws://127.0.0.1:${PORT}/api/device-relay`
  );

  t.after(async () => {
    ws.terminate();
    await new Promise(resolve => server.close(resolve));
  });

  assert.equal(server.listenerCount('upgrade'), 1);

  await once(ws, 'open');

  const reply = once(ws, 'message');

  ws.send(JSON.stringify({
    type: 'hello',
    role: 'phone',
    deviceId: id,
    token
  }));

  const [raw] = await reply;

  assert.equal(
    JSON.parse(raw.toString()).type,
    'hello-ack'
  );

  const closed = once(ws, 'close');

  ws.close();

  await closed;
});