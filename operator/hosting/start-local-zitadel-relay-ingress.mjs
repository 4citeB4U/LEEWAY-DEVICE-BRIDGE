/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.LOCAL.AUTHENTICATED.INGRESS
TAG: LEEWAY.ZITADEL.SOVEREIGN.RELAY.INGRESS.V1
WHAT = Restore the owner-authenticated MCP seam in front of the already-running sovereign relay.
WHY = The physical Device Bridge relay can be healthy while the public MCP listener on port 4271 is absent.
WHO = Creator-authorized local host and authenticated Zitadel owner clients.
WHERE = operator/hosting/start-local-zitadel-relay-ingress.mjs.
WHEN = 2026-11-30 America/Chicago.
HOW = Strict Zitadel read/execute JWT verification, loopback-only upstream forwarding, and scope separation.
AUTHORITY = Authentication and transport seam only; the relay/device adapters retain capability and execution authority.
LICENSE = MIT
*/
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { resolve as resolvePath } from 'node:path';
import { createZitadelAuthenticator } from '../identity/zitadel-access.mjs';

const MAX_BODY_BYTES = 1024 * 1024;

function exactHttpsUrl(value, expectedPath, code) {
  let url;
  try { url = new URL(String(value || '')); } catch { throw Error(code); }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password ||
      url.search || url.hash || url.pathname !== expectedPath) throw Error(code);
  return url;
}

function loopbackMcpUrl(value) {
  let url;
  try { url = new URL(String(value || 'http://127.0.0.1:8008/mcp')); } catch {
    throw Error('LOCAL_RELAY_UPSTREAM_INVALID');
  }
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' ||
      url.username || url.password || url.search || url.hash || url.pathname !== '/mcp') {
    throw Error('LOCAL_RELAY_UPSTREAM_INVALID');
  }
  return url;
}

export function resolveLocalRelayIngressConfig(env = process.env) {
  const issuer = exactHttpsUrl(env.LEEWAY_OIDC_ISSUER || env.LEEWAY_MCP_AUTH_ISSUER, '/', 'LOCAL_INGRESS_ISSUER_INVALID');
  const resource = exactHttpsUrl(env.LEEWAY_MCP_RESOURCE || env.LEEWAY_MCP_AUDIENCE, '/mcp', 'LOCAL_INGRESS_RESOURCE_INVALID');
  const ownerSubject = String(env.LEEWAY_OIDC_OWNER_SUB || env.LEEWAY_MCP_OWNER_SUB || '').trim();
  if (!/^[A-Za-z0-9_-][A-Za-z0-9_.:-]{7,127}$/.test(ownerSubject)) throw Error('LOCAL_INGRESS_OWNER_SUB_REQUIRED');
  const port = Number(String(env.LEEWAY_DEVICE_BRIDGE_HTTP_PORT || '4271').trim());
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('LOCAL_INGRESS_PORT_INVALID');
  const tokenAudiences = [...new Set(String(env.LEEWAY_MCP_TOKEN_AUDIENCES || env.LEEWAY_MCP_PROJECT_ID || '')
    .split(/[\n,]/).map(value => value.trim()).filter(Boolean))];
  if (tokenAudiences.some(value => value.length > 256 || !/^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,255}$/.test(value))) {
    throw Error('LOCAL_INGRESS_TOKEN_AUDIENCE_INVALID');
  }
  const ownerToken = String(env.LEEWAY_DEVICE_BRIDGE_OWNER_TOKEN || env.LEEWAY_CODEX_OWNER_TOKEN || '');
  return Object.freeze({
    issuer: issuer.href.replace(/\/$/, ''),
    resource: resource.href,
    ownerSubject,
    port,
    allowedHost: resource.host,
    upstream: loopbackMcpUrl(env.LEEWAY_LOCAL_RELAY_MCP_URL),
    tokenAudiences: Object.freeze(tokenAudiences),
    ownerToken: ownerToken.length >= 32 ? ownerToken : null,
  });
}

function json(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > MAX_BODY_BYTES) throw Error('MCP_BODY_TOO_LARGE');
    chunks.push(Buffer.from(chunk));
  }
  const bytes = Buffer.concat(chunks);
  JSON.parse(bytes.toString('utf8'));
  return bytes;
}

export function createLocalRelayIngressServer({
  config,
  authenticateRead,
  authenticateExecute,
  fetchImpl = globalThis.fetch,
  log = () => {},
} = {}) {
  if (!config || typeof authenticateRead !== 'function' || typeof authenticateExecute !== 'function' || typeof fetchImpl !== 'function') {
    throw Error('LOCAL_INGRESS_CONFIGURATION_REQUIRED');
  }
  return http.createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff');
    const route = String(req.url || '').split('?')[0];
    if (String(req.url || '').includes('?') || String(req.url || '').includes('#')) return json(res, 404, { error: 'NOT_FOUND' });

    if (route === '/healthz' && (req.method === 'GET' || req.method === 'HEAD')) {
      if (req.method === 'HEAD') return json(res, 200, {});
      return json(res, 200, { service: 'leeway-local-zitadel-relay-ingress', status: 'RUNNING', executionScopeConfigured: Boolean(config.ownerToken) });
    }
    if (route === '/readyz' && (req.method === 'GET' || req.method === 'HEAD')) {
      try {
        const probe = await fetchImpl(new URL('/api/devices', config.upstream), { signal: AbortSignal.timeout(3000), redirect: 'error' });
        if (!probe.ok) throw Error('UPSTREAM_NOT_READY');
        if (req.method === 'HEAD') return json(res, 200, {});
        return json(res, 200, { service: 'leeway-local-zitadel-relay-ingress', status: 'READY', upstream: 'SOVEREIGN_RELAY_OBSERVED' });
      } catch {
        return json(res, 503, { service: 'leeway-local-zitadel-relay-ingress', status: 'NOT_READY', upstream: 'UNAVAILABLE' });
      }
    }
    if (route === '/.well-known/oauth-protected-resource' || route === '/.well-known/oauth-protected-resource/mcp') {
      if (req.method !== 'GET') return json(res, 405, { error: 'METHOD_NOT_ALLOWED' }, { allow: 'GET' });
      return json(res, 200, {
        resource: config.resource,
        authorization_servers: [config.issuer],
        scopes_supported: ['device.bridge.read', 'device.bridge.execute'],
        bearer_methods_supported: ['header'],
        resource_documentation: 'https://github.com/4citeB4U/LEEWAY-DEVICE-BRIDGE',
      });
    }
    if (route !== '/mcp') return json(res, 404, { error: 'NOT_FOUND' });
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const effectiveHost = forwardedHost || req.headers.host;
    if (effectiveHost !== config.allowedHost) return json(res, 403, { error: 'MCP_HOST_DENIED' });
    if (req.method === 'GET') return json(res, 200, {
      service: 'leeway-device-bridge-mcp', status: 'ONLINE', transport: 'STREAMABLE_HTTP_MCP', authentication: 'ZITADEL_OWNER_REQUIRED',
    });
    if (req.method !== 'POST') return json(res, 405, { error: 'METHOD_NOT_ALLOWED' }, { allow: 'GET, POST' });
    if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type'] || ''))) return json(res, 415, { error: 'JSON_CONTENT_TYPE_REQUIRED' });

    let executeAuthorized = false;
    let readAuthorized = false;
    try { executeAuthorized = Boolean(await authenticateExecute(req)); } catch {}
    if (!executeAuthorized) {
      try { readAuthorized = Boolean(await authenticateRead(req)); } catch {}
    }
    if (!executeAuthorized && !readAuthorized) return json(res, 401, { error: 'MCP_AUTHENTICATION_REQUIRED' });
    if (executeAuthorized && !config.ownerToken) return json(res, 503, { error: 'LOCAL_EXECUTION_AUTHORITY_UNAVAILABLE' });

    let body;
    try { body = await readBody(req); }
    catch (error) { return json(res, error.message === 'MCP_BODY_TOO_LARGE' ? 413 : 400, { error: error.message === 'MCP_BODY_TOO_LARGE' ? error.message : 'INVALID_JSON' }); }
    try {
      const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
      if (executeAuthorized) headers.authorization = `Bearer ${config.ownerToken}`;
      const upstream = await fetchImpl(config.upstream, { method: 'POST', headers, body, signal: AbortSignal.timeout(1_830_000), redirect: 'error' });
      const responseBody = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(upstream.status, {
        'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(responseBody);
    } catch (error) {
      log(JSON.stringify({ service: 'leeway-local-zitadel-relay-ingress', event: 'UPSTREAM_FORWARD_FAILED', reasonCode: error?.name === 'TimeoutError' ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE' }));
      return json(res, 502, { error: 'SOVEREIGN_RELAY_UNAVAILABLE' });
    }
  });
}

export async function startLocalZitadelRelayIngress({ env = process.env, fetchImpl = globalThis.fetch, log = console.error } = {}) {
  const config = resolveLocalRelayIngressConfig(env);
  const common = { issuer: config.issuer, resource: config.resource, ownerSubject: config.ownerSubject, tokenAudiences: config.tokenAudiences, fetchImpl };
  const authenticateRead = createZitadelAuthenticator({ ...common, permission: 'device.bridge.read' });
  const authenticateExecute = createZitadelAuthenticator({ ...common, permission: 'device.bridge.execute' });
  const server = createLocalRelayIngressServer({ config, authenticateRead, authenticateExecute, fetchImpl, log });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, '127.0.0.1', resolve);
  });
  log(JSON.stringify({ service: 'leeway-local-zitadel-relay-ingress', status: 'BOUND', port: config.port, resource: config.resource, upstream: 'LOOPBACK_SOVEREIGN_RELAY', executionScopeConfigured: Boolean(config.ownerToken) }));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolvePath(process.argv[1])).href) {
  startLocalZitadelRelayIngress().catch(error => {
    console.error('LOCAL_ZITADEL_RELAY_INGRESS_STARTUP_DENIED ' + (/^[A-Z0-9_]+$/.test(error?.message || '') ? error.message : 'STARTUP_FAILURE'));
    process.exitCode = 1;
  });
}
