import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const host = path.join(root, 'apps', 'extension', 'native-host', 'leeway-device-bridge-host.mjs');
function frame(value) { const body = Buffer.from(JSON.stringify(value)); const h = Buffer.alloc(4); h.writeUInt32LE(body.length); return Buffer.concat([h, body]); }
function readFrame(buffer) { const n = buffer.readUInt32LE(0); return JSON.parse(buffer.subarray(4, n + 4).toString()); }

test('native host authenticates through existing bridge and acknowledges bounded excerpt', async () => {
  const server = createServer((req, res) => {
    let body = ''; req.on('data', chunk => { body += chunk; }); req.on('end', () => {
      assert.equal(req.headers.authorization, 'Bearer ' + 'x'.repeat(64));
      const parsed = JSON.parse(body);
      assert.equal(parsed.params.name, 'bridge_capabilities');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ result: { content: [{ type: 'text', text: JSON.stringify({ ok: true, capabilities: [{ name: 'device.info', granted: true }] }) }] } }));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const child = spawn(process.execPath, [host], { env: { ...process.env, LEEWAY_DEVICE_BRIDGE_GATEWAY_URL: `http://127.0.0.1:${port}/mcp`, LEEWAY_DEVICE_BRIDGE_OWNER_TOKEN: 'x'.repeat(64) }, stdio: ['pipe', 'pipe', 'pipe'] });
  let output = Buffer.alloc(0); const messages = []; child.stdout.on('data', chunk => { output = Buffer.concat([output, chunk]); while (output.length >= 4 && output.length >= output.readUInt32LE(0) + 4) { const n = output.readUInt32LE(0); messages.push(readFrame(output)); output = output.subarray(n + 4); } });
  child.stdin.write(frame({ type: 'leeway.extension.hello', version: 2 }));
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(messages[0].authenticated, true); assert.equal(messages[0].capabilities[0], 'page.excerpt.submit');
  child.stdin.write(frame({ type: 'leeway.extension.page-excerpt', version: 2, sessionId: messages[0].sessionId, requestId: 'req-1', excerpt: { href: 'https://example.com', title: 'Example', selection: 'Hello' } }));
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(messages[1].accepted, true); assert.equal(messages[1].requestId, 'req-1');
  child.kill(); server.close();
});
