/* LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE_BRIDGE.BROWSER_EXTENSION.NATIVE_HOST
TAG: LEEWAY.EXTENSION.V2.WINDOWS.NATIVE.HOST
WHAT: Native-messaging adapter for the existing LeeWay Device Bridge.
WHY: Bind Chrome/Edge and other Chromium browsers to one owner-authenticated bridge.
AUTHORITY: Adapter only; Runtime/Device Bridge remains authoritative.
*/
import { randomUUID } from 'node:crypto';

const VERSION = 2;
const MAX_FRAME = 1024 * 1024;
const MAX_PENDING = 16;
const gateway = process.env.LEEWAY_DEVICE_BRIDGE_GATEWAY_URL || 'http://127.0.0.1:8008/mcp';
const ownerToken = process.env.LEEWAY_DEVICE_BRIDGE_OWNER_TOKEN || '';
const deviceId = process.env.LEEWAY_NATIVE_DEVICE_ID || 'pc-primary';
const ownerSubject = process.env.LEEWAY_OWNER_SUBJECT || '';
const tenantId = process.env.LEEWAY_TENANT_ID || '';
const browserInstanceId = process.env.LEEWAY_BROWSER_INSTANCE_ID || randomUUID();
const pending = [];
let session = null;
let input = Buffer.alloc(0);

function writeMessage(value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length, 0);
  process.stdout.write(Buffer.concat([header, body]));
}

async function bridgeCall(name, args) {
  if (!/^https?:$/.test(new URL(gateway).protocol)) throw new Error('GATEWAY_URL_INVALID');
  if (!ownerToken || ownerToken.length < 32) throw new Error('OWNER_TOKEN_UNAVAILABLE');
  const response = await fetch(gateway, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: randomUUID(), method: 'tools/call', params: { name, arguments: args } }),
  });
  if (!response.ok) throw new Error(`GATEWAY_HTTP_${response.status}`);
  return response.json();
}

async function hello(message) {
  if (message.version !== VERSION || message.type !== 'leeway.extension.hello') throw new Error('HELLO_INVALID');
  const caps = await bridgeCall('bridge_capabilities', { deviceId });
  const text = caps?.result?.content?.[0]?.text || '';
  const result = JSON.parse(text);
  if (result?.ok !== true || !result.capabilities?.some(x => x.name === 'device.info' && x.granted === true)) throw new Error('DEVICE_AUTHENTICATION_NOT_QUALIFIED');
  session = randomUUID();
  writeMessage({ type: 'leeway.extension.hello-ack', version: VERSION, authenticated: true, sessionId: session, capabilities: ['page.excerpt.submit'], ownerSubject, tenantId, browserInstanceId, deviceId });
}

function excerpt(message) {
  if (!session || message.sessionId !== session || message.version !== VERSION || message.type !== 'leeway.extension.page-excerpt') throw new Error('SESSION_NOT_AUTHENTICATED');
  const item = message.excerpt;
  if (!item || typeof item.href !== 'string' || typeof item.title !== 'string' || typeof item.selection !== 'string' || item.selection.length < 1 || item.selection.length > 8192) throw new Error('EXCERPT_INVALID');
  if (pending.length >= MAX_PENDING) throw new Error('TOO_MANY_PENDING_REQUESTS');
  pending.push({ requestId: message.requestId, receivedAt: new Date().toISOString(), excerpt: item });
  pending.shift();
  writeMessage({ type: 'leeway.extension.receipt', requestId: message.requestId, sessionId: session, accepted: true, authority: 'NATIVE_HOST_ACK_NOT_VERITAS' });
}

async function handle(message) {
  if (message?.type === 'leeway.extension.hello') return hello(message);
  if (message?.type === 'leeway.extension.page-excerpt') return excerpt(message);
  throw new Error('MESSAGE_TYPE_UNSUPPORTED');
}

process.stdin.on('data', chunk => {
  input = Buffer.concat([input, chunk]);
  while (input.length >= 4) {
    const length = input.readUInt32LE(0);
    if (length > MAX_FRAME) { writeMessage({ type: 'leeway.extension.error', error: 'FRAME_TOO_LARGE' }); process.exit(1); }
    if (input.length < length + 4) return;
    const body = input.subarray(4, length + 4); input = input.subarray(length + 4);
    let message;
    try { message = JSON.parse(body.toString('utf8')); } catch { writeMessage({ type: 'leeway.extension.error', error: 'MESSAGE_INVALID' }); continue; }
    Promise.resolve(handle(message)).catch(error => writeMessage({ type: 'leeway.extension.error', error: String(error.message || error).slice(0, 128) }));
  }
});
