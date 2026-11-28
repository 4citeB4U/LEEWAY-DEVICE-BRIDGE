/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.GATEWAY.TEST
TAG: LEEWAY.SINGLE.LISTENER.QUALIFICATION
AUTHORITY: Isolated engineering test only.
*/

import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';

import {
  createPublicMcpHttpServer
} from '../../operator/hosting/start-public-mcp-ingress.mjs';

import {
  createDeviceRelayServer
} from '../../api/device-relay.mjs';

test('relay and MCP health share one HTTP listener', async t => {
  let relay;

  const server = createPublicMcpHttpServer({
    env: {},
    attachQualifiedRelay(httpServer) {
      relay = createDeviceRelayServer({
        httpServer,
        verifyEnrollment(candidate) {
          // Synthetic test fixture only.
          return candidate.role === 'phone'
            && candidate.deviceId === 'qualification-fixture'
            && candidate.token === 'isolated-test-fixture-token';
        }
      });
    }
  });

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

  const port = server.address().port;
  const health = await fetch(
    `http://127.0.0.1:${port}/healthz`
  );

  assert.equal(health.status, 200);

  const ws = new WebSocket(
    `ws://127.0.0.1:${port}/api/device-relay`
  );

  await once(ws, 'open');

  const reply = once(ws, 'message');

  ws.send(JSON.stringify({
    type: 'hello',
    role: 'phone',
    deviceId: 'qualification-fixture',
    token: 'isolated-test-fixture-token'
  }));

  const [message] = await reply;
  const body = JSON.parse(message.toString());

  assert.equal(body.type, 'hello-ack');
  assert.equal(body.authority, 'TRANSPORT_ONLY');

  ws.close();
  await once(ws, 'close');

  const invalid = new WebSocket(
    `ws://127.0.0.1:${port}/unapproved-route`
  );

  const [error] = await once(invalid, 'error');

  assert.match(error.message, /404/);
});

test('default gateway has no relay upgrade admission', () => {
  const server = createPublicMcpHttpServer({ env: {} });

  assert.equal(server.listenerCount('upgrade'), 0);
});
test('managed relay requires an injected enrollment verifier', () => {
  const server = createPublicMcpHttpServer({ env: {} });

  assert.throws(
    () => createDeviceRelayServer({ httpServer: server }),
    /TRUSTED_RELAY_ADMISSION_REQUIRED/
  );
});

test('managed relay rejects unenrolled device before room creation', async t => {
  let relay;

  const server = createPublicMcpHttpServer({
    env: {},
    attachQualifiedRelay(httpServer) {
      relay = createDeviceRelayServer({
        httpServer,
        verifyEnrollment: () => false
      });
    }
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  t.after(async () => {
    for (const ws of relay.wss.clients) ws.terminate();
    relay.wss.close();
    await new Promise(resolve => server.close(resolve));
  });

  const ws = new WebSocket(
    `ws://127.0.0.1:${server.address().port}/api/device-relay`
  );

  await once(ws, 'open');

  const reply = once(ws, 'message');
  const closed = once(ws, 'close');

  ws.send(JSON.stringify({
    type: 'hello',
    role: 'phone',
    deviceId: 'unenrolled-test-fixture',
    token: 'untrusted-fixture-token'
  }));

  const [raw] = await reply;
  const result = JSON.parse(raw.toString());

  assert.equal(result.type, 'error');
  assert.equal(result.error, 'TRUSTED_ENROLLMENT_REQUIRED');

  await closed;

  assert.equal(relay.rooms.size, 0);
});
