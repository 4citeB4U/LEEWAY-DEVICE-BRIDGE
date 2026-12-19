/* LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.IDENTITY.TEST
TAG: TRUSTED-REGISTRY-DEVICE-DISCOVERY
WHAT: Prove adapter configuration cannot masquerade as registered-device identity
WHY: Device enumeration must be neutral across hosts and list only trusted Runtime registry entries
HOW: Real MCP SDK calls with isolated adapters and injected registry fixtures
LICENSE: Internal LeeWay governance.
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { Bridge } from '../../packages/protocol/index.mjs';
import { createServer } from '../../apps/desktop/mcp-server.mjs';

async function readDevices(t, bridge) {
  const server = createServer(bridge);
  const client = new Client({ name: 'registered-device-discovery-test', version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  t.after(async () => { await client.close(); await server.close(); });
  const response = await client.callTool({ name: 'bridge_devices', arguments: {} });
  return JSON.parse(response.content[0].text);
}

test('unbound registration authority lists no configured adapter as a device', async t => {
  const bridge = new Bridge([{
    id: 'development-adapter', grants: ['device.health'],
    adapter: { discover: async () => ['device.health'], execute: async () => ({ ok: true }) },
  }], { admission: async () => false, receiptSink: async () => {} });

  const result = await readDevices(t, bridge);
  assert.deepEqual(result.devices, []);
  assert.equal(result.registrationState, 'REGISTRATION_AUTHORITY_UNBOUND');
  assert.equal(result.registrationAuthority, null);
  assert.equal(result.reachability, 'NOT_PROBED');
});

test('only registered IDs with usable configured adapters are listed', async t => {
  const bridge = new Bridge([
    { id: 'adapter-alpha', grants: ['device.health'], adapter: { discover: async () => ['device.health'], execute: async () => ({}) } },
    { id: 'adapter-beta', grants: ['device.health'], adapter: { discover: async () => ['device.health'], execute: async () => ({}) } },
  ], {
    admission: async () => false,
    receiptSink: async () => {},
    deviceRegistry: new Map([
      ['adapter-alpha', { platform: 'portable-platform' }],
      ['registry-only', { platform: 'other-platform' }],
      ['adapter-beta', {}],
    ]),
  });

  const result = await readDevices(t, bridge);
  assert.deepEqual(result.devices, ['adapter-alpha']);
  assert.equal(result.registrationState, 'TRUSTED_REGISTRY_READ');
  assert.equal(result.registrationAuthority, 'TRUSTED_RUNTIME_DEVICE_REGISTRY');
  assert.equal(result.reachability, 'NOT_PROBED');
});

test('empty registry keeps the bridge online and reports an absent target without masking it as a bridge failure', async t => {
  const bridge = new Bridge([], {
    admission: async () => false,
    receiptSink: async () => {},
    deviceRegistry: new Map(),
  });
  const server = createServer(bridge, { deviceRegistry: bridge.deviceRegistry });
  const client = new Client({ name: 'no-device-bridge-test', version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  t.after(async () => { await client.close(); await server.close(); });

  const devices = JSON.parse((await client.callTool({ name: 'bridge_devices', arguments: {} })).content[0].text);
  assert.deepEqual(devices.devices, []);
  assert.equal(devices.bridgeStatus, 'ONLINE');
  assert.equal(devices.deviceIndependentToolsAvailable, true);
  assert.equal(devices.deviceOperations, 'NO_ENROLLED_TARGET');
  assert.equal(devices.registrationState, 'NO_REGISTERED_ADAPTERS');

  const caps = JSON.parse((await client.callTool({ name: 'bridge_capabilities', arguments: { deviceId: 'pc-primary' } })).content[0].text);
  assert.equal(caps.error, 'DEVICE_NOT_CONFIGURED');
  assert.notEqual(caps.error, 'DISCOVERY_FAILED');
  assert.equal(caps.bridgeStatus, 'ONLINE');
  assert.equal(caps.deviceIndependentToolsAvailable, true);
  assert.equal(caps.executionAdmission, 'NO_TARGET_AVAILABLE');
});

test('real MCP stdio process stays online with an empty device configuration', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-no-device-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const configPath = path.join(root, 'config.json');
  await fs.writeFile(configPath, JSON.stringify({ devices: [], receipts: 'receipts.jsonl' }));

  const client = new Client({ name: 'no-device-stdio-test', version: '1' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.resolve('apps/desktop/mcp-server.mjs'), configPath],
    stderr: 'pipe',
  });
  t.after(async () => { await client.close(); });
  await client.connect(transport);

  const tools = await client.listTools();
  assert.ok(tools.tools.some(tool => tool.name === 'leeway_operating_contract'));
  const devices = JSON.parse((await client.callTool({ name: 'bridge_devices', arguments: {} })).content[0].text);
  assert.deepEqual(devices.devices, []);
  assert.equal(devices.bridgeStatus, 'ONLINE');
  assert.equal(devices.deviceOperations, 'NO_ENROLLED_TARGET');
  const caps = JSON.parse((await client.callTool({ name: 'bridge_capabilities', arguments: { deviceId: 'pc-primary' } })).content[0].text);
  assert.equal(caps.error, 'DEVICE_NOT_CONFIGURED');
  assert.equal(caps.executionAdmission, 'NO_TARGET_AVAILABLE');
});

test('legacy configured IDs are not synthesized into the production admission registry', async () => {
  const { createProductionAdmission } = await import('../../apps/desktop/mcp-server.mjs');
  const admission = createProductionAdmission([
    { id: 'adapter-only', platform: 'portable-platform' },
  ], {
    adapterRegistry: { adapters: [{ platform: 'portable-platform', capabilities: { 'device.health': { state: 'AVAILABLE' } } }] },
    formulaPreGate: async () => true,
    veritasPreGate: async () => true,
  });

  assert.equal(await admission({ deviceId: 'adapter-only', capability: 'device.health', args: {} }), false);
});

test('any separately enrolled Windows adapter is discoverable without a primary-PC alias', async t => {
  const signedFields = id => ({
    id, deviceId:id, platform:'windows',identityVerified:true,
    registrationState:'TRUSTED_REGISTRY_READ',
    identitySource:'WINDOWS_CIM_READONLY',
    passportAuthority:'OWNER_SIGNED_WINDOWS_PASSPORT',
    ownerSubject:'owner-fixture-subject-verified',
    passportSha256:'b'.repeat(64)
  });
  const bridge = new Bridge([
    {id:'windows-custom-01',grants:['device.health'],adapter:{discover:async()=>['device.health'],execute:async()=>({})}},
    {id:'windows-untrusted-02',grants:['device.health'],adapter:{discover:async()=>['device.health'],execute:async()=>({})}},
    {id:'windows-mismatch-03',grants:['device.health'],adapter:{discover:async()=>['device.health'],execute:async()=>({})}},
    {id:'android-enrolled-01',grants:['device.health'],adapter:{discover:async()=>['device.health'],execute:async()=>({})}}
  ],{
    admission:async()=>false,receiptSink:async()=>{},
    deviceRegistry:new Map([
      ['windows-custom-01',signedFields('windows-custom-01')],
      ['windows-untrusted-02',{...signedFields('windows-untrusted-02'),identityVerified:false}],
      ['windows-mismatch-03',{...signedFields('windows-mismatch-03'),deviceId:'wrong-identity'}],
      ['android-enrolled-01',{id:'android-enrolled-01',platform:'android',registrationState:'REGISTERED'}]
    ])
  });
  const result=await readDevices(t,bridge);
  assert.deepEqual(result.devices,['windows-custom-01','android-enrolled-01']);
  assert.equal(result.registrationState,'TRUSTED_REGISTRY_READ');
  assert.equal(result.reachability,'NOT_PROBED');
});
