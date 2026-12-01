import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createLocalRelayIngressServer, resolveLocalRelayIngressConfig } from '../../operator/hosting/start-local-zitadel-relay-ingress.mjs';

const base = {
  LEEWAY_OIDC_ISSUER: 'https://issuer.example.test',
  LEEWAY_MCP_RESOURCE: 'https://bridge.example.test/mcp',
  LEEWAY_OIDC_OWNER_SUB: '397621082842543343',
  LEEWAY_DEVICE_BRIDGE_HTTP_PORT: '4271',
  LEEWAY_MCP_PROJECT_ID: '397622361785898800',
  LEEWAY_DEVICE_BRIDGE_OWNER_TOKEN: 'x'.repeat(64),
};

test('local relay ingress configuration is exact and loopback-only', () => {
  const config = resolveLocalRelayIngressConfig(base);
  assert.equal(config.allowedHost, 'bridge.example.test');
  assert.equal(config.upstream.href, 'http://127.0.0.1:8008/mcp');
  assert.equal(config.ownerToken.length, 64);
  assert.throws(() => resolveLocalRelayIngressConfig({ ...base, LEEWAY_LOCAL_RELAY_MCP_URL: 'https://remote.example/mcp' }), /LOCAL_RELAY_UPSTREAM_INVALID/);
  assert.throws(() => resolveLocalRelayIngressConfig({ ...base, LEEWAY_MCP_RESOURCE: 'http://bridge.example.test/mcp' }), /LOCAL_INGRESS_RESOURCE_INVALID/);
});

test('ingress denies unauthenticated MCP and separates read from execute forwarding', async t => {
  const config = resolveLocalRelayIngressConfig({ ...base, LEEWAY_DEVICE_BRIDGE_HTTP_PORT: '4272' });
  const forwards = [];
  const server = createLocalRelayIngressServer({
    config,
    authenticateRead: req => req.headers.authorization === 'Bearer read',
    authenticateExecute: req => req.headers.authorization === 'Bearer execute',
    fetchImpl: async (url, options = {}) => {
      if (new URL(url).pathname === '/api/devices') return new Response('{"devices":["pc-primary"]}', { status: 200 });
      forwards.push({ url: String(url), authorization: options.headers.authorization || null, body: Buffer.from(options.body).toString('utf8') });
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { tools: [] } }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const request = authorization => fetch(origin + '/mcp', { method: 'POST', headers: { 'x-forwarded-host': config.allowedHost, 'content-type': 'application/json', ...(authorization ? { authorization } : {}) }, body });

  assert.equal((await request(null)).status, 401);
  assert.equal((await request('Bearer read')).status, 200);
  assert.equal(forwards.at(-1).authorization, null);
  assert.equal((await request('Bearer execute')).status, 200);
  assert.equal(forwards.at(-1).authorization, `Bearer ${config.ownerToken}`);
  assert.equal((await fetch(origin + '/readyz')).status, 200);
  const metadata = await (await fetch(origin + '/.well-known/oauth-protected-resource/mcp')).json();
  assert.equal(metadata.resource, config.resource);
  assert.deepEqual(metadata.authorization_servers, [config.issuer]);
});

test('execute scope fails closed when local owner authorization is unavailable', async t => {
  const config = resolveLocalRelayIngressConfig({ ...base, LEEWAY_DEVICE_BRIDGE_OWNER_TOKEN: '', LEEWAY_CODEX_OWNER_TOKEN: '' });
  const server = createLocalRelayIngressServer({
    config,
    authenticateRead: () => false,
    authenticateExecute: () => true,
    fetchImpl: async () => { throw Error('MUST_NOT_FORWARD'); },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/mcp`, {
    method: 'POST', headers: { 'x-forwarded-host': config.allowedHost, 'content-type': 'application/json', authorization: 'Bearer execute' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'LOCAL_EXECUTION_AUTHORITY_UNAVAILABLE');
});
