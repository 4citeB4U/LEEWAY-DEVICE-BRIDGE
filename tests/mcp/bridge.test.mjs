/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.MCP_TEST
TAG: TEST.MCP.PRODUCTION_SKILL_BOOTSTRAP.V1
5WH:
WHAT = Test production Device Bridge MCP bootstrap and fail-closed C3 behavior.
WHY = Ensure mandatory skills load before tool use without granting execution authority.
WHO = LeeWay Device Bridge maintainers and CI.
WHERE = tests/mcp/bridge.test.mjs
WHEN = 2026-12-18
HOW = Real SDK stdio client, temporary configured skill source and deny-by-default Runtime admission.
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { WebSocketServer } from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Bridge, digest } from '../../packages/protocol/index.mjs';
import { RelayAdapter, parseRemoteQualified } from '../../packages/agent-relay/index.mjs';
import { DesktopAdapter } from '../../apps/desktop/adapter.mjs';
import { createServer } from '../../apps/desktop/mcp-server.mjs';

test('real SDK stdio tools/list and tools/call fail-closed without canonical C3 authority', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-mcp-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'workspace'));
  await fs.writeFile(path.join(root, 'AGENTS.md'), '# Test Agent Skills instructions');
  await fs.writeFile(path.join(root, 'MEMORY.md'), '# Test Agent Skills memory');
  const skillsRoot = path.join(root, 'skills');
  await fs.mkdir(skillsRoot);
  const mandatorySkillIds = [
    'moe-skill-master', 'leeway-engineering-master', 'leeway-standards-enforcer', 'leeway-engineering-header',
    'leeway-dialect-and-executive-presence', 'leeway-agent-operating-loop',
    'leeway-human-conversation', 'leeway-og-expressive-identity', 'leeway-skill-orchestrator'
  ];
  for (const skillId of mandatorySkillIds) {
    const dir = path.join(skillsRoot, skillId);
    await fs.mkdir(dir);
    await fs.writeFile(path.join(dir, 'SKILL.md'), `---\nname: ${skillId}\ndescription: Mandatory bootstrap test fixture\n---\n# ${skillId}\n`);
  }
  const policyRoot = path.join(root, 'config');
  await fs.mkdir(policyRoot);
  await fs.writeFile(path.join(policyRoot, 'mandatory-skill-bootstrap.v1.json'), JSON.stringify({
    policy_id: 'LEEWAY.MANDATORY.SKILL.BOOTSTRAP.V1',
    schema_version: '1.0.0',
    mandatory_skill_ids: mandatorySkillIds,
  }));
  await fs.writeFile(path.join(root, 'config.json'), JSON.stringify({ devices: [{ id: 'test-host', type: 'desktop', workspace: 'workspace', skillsRoot: 'skills', grants: ['device.health', 'device.files.read', 'device.files.write', 'device.ui.tap', 'skills.list', 'skills.read'] }], receipts: 'receipts.jsonl' }));
  const client = new Client({ name: 'acceptance-test', version: '1.0.0' });
  const transport = new StdioClientTransport({ command: process.execPath, args: [path.resolve('apps/desktop/mcp-server.mjs'), path.join(root, 'config.json')], stderr: 'pipe' });
  t.after(() => client.close());
  await client.connect(transport);
  const bootstrapResult = await client.callTool({ name: 'leeway_skill_bootstrap', arguments: {} });
  const bootstrap = JSON.parse(bootstrapResult.content[0].text);
  assert.ok(bootstrap.state === 'BOOTSTRAP_LOADED', JSON.stringify(bootstrap));
  assert.deepEqual(bootstrap.loadedSkillIds.sort(), mandatorySkillIds.slice().sort());
  assert.equal(bootstrap.canonicalStandardsReadByThisTool, false);
  assert.match(client.getInstructions() || '', /LeeWay Device Bridge Agent Operating Contract/);
  assert.match(client.getInstructions() || '', /INVESTIGATE.*CONTINUE/);
  const listing = await client.listTools();
  assert.ok(listing.tools.some(x => x.name === 'leeway_operating_contract'));
  assert.ok(listing.tools.some(x => x.name === 'device_files_write' && x.inputSchema.properties.deviceId));
  const contractResult = await client.callTool({ name: 'leeway_operating_contract', arguments: {} });
  const contract = JSON.parse(contractResult.content[0].text);
  assert.equal(contract.contractId, 'LEEWAY_DEVICE_BRIDGE_AGENT_OPERATING_CONTRACT');
  assert.equal(contract.version, '1.3.0');
  assert.match(contract.contract, /GATE 0 — AGENT LEE VOICE IS MANDATORY/);
  assert.match(contract.contract, /GATE0_RESPONSE_FAIL/);
  assert.match(contract.contract, /4citeB4U\/LeeWay-Standards/);
  assert.match(contract.contract, /4citeB4U\/LeeWay-Engineering/);
  assert.match(contract.contract, /4citeB4U\/Receipt-Authority/);
  assert.match(contract.contract, /public GitHub is not a receipt writer/);
  assert.match(contract.contract, /GATE P — PORTABLE CODE WRITING AND DEVICE AUTHORITY/);
  assert.match(contract.contract, /CONTRACT_PORTABLE, ADAPTER_IMPLEMENTED and PLATFORM_TESTED/);
  assert.match(contract.contract, /OBSERVED_LIMITED_DISCOVERY/);
  assert.match(contract.contract, /VERIFIED, OBSERVED, INFERRED, BLOCKED or FAILED/);
  assert.equal(contract.enforcementBoundary, 'CLIENT_GUIDANCE_AND_EXISTING_RUNTIME_ADMISSION');
  const invoke = async (name, args) => {
    const r = await client.callTool({ name, arguments: args });
    return { ...JSON.parse(r.content[0].text), isError: r.isError };
  };
  const scope = { deviceId: 'test-host' };
  const caps = await invoke('bridge_capabilities', scope);
  assert.equal(caps.capabilities.find(x => x.name === 'device.files.write').granted, true);
  assert.ok(!caps.capabilities.some(x => x.name === 'device.ui.tap'));
  const written = await invoke('device_files_write', { ...scope, arguments: { path: 'proof.txt', text: 'device bridge proof' } });
  assert.equal(written.ok, false);
  assert.equal(written.error, 'ADMISSION_DENIED');
  const read = await invoke('device_files_read', { ...scope, arguments: { path: 'proof.txt' } });
  assert.equal(read.ok, false);
  assert.equal(read.error, 'ADMISSION_DENIED');
  const { sha256, ...body } = read.receipt;
  assert.equal(sha256, digest(body));
  assert.equal(read.receipt.formula, 'NOT_EVALUATED');
  await assert.rejects(fs.stat(path.join(root, 'workspace', 'proof.txt')), { code: 'ENOENT' });
  assert.equal((await invoke('device_files_write', { ...scope, arguments: { path: 'proof.txt', text: 'overwrite' } })).error, 'ADMISSION_DENIED');
  assert.equal((await invoke('device_files_read', { ...scope, arguments: { path: '../config.json' } })).ok, false);
  assert.equal((await invoke('device_ui_tap', { ...scope, arguments: { x: 1, y: 1 } })).error, 'ADMISSION_DENIED');
  assert.equal((await invoke('device_info', { ...scope, arguments: {} })).error, 'CAPABILITY_NOT_GRANTED');
  assert.equal((await invoke('device_health', { deviceId: 'unknown', arguments: {} })).error, 'UNKNOWN_DEVICE');
  const invalid = await client.callTool({ name: 'device_ui_tap', arguments: { ...scope, arguments: { x: -1, y: 1 } } });
  assert.equal(invalid.isError, true);
  const records = (await fs.readFile(path.join(root, 'receipts.jsonl'), 'utf8')).trim().split('\n').map(JSON.parse);
  assert.ok(records.some(r => r.outcome === 'BLOCKED'));
  assert.ok(records.filter(r => r.outcome === 'PASS').every(r => records.some(p => p.sha256 === r.previousHash && p.outcome === 'ADMITTED')));
  assert.ok(!JSON.stringify(records).includes('device bridge proof'));
});

test('admission denies by default, capability withdrawal and receipt failures do not execute', async () => {
  let count = 0;
  let supported = ['device.health'];
  const device = { id: 'host', grants: ['device.health'], adapter: { discover: async () => supported, execute: async () => { count++; return { ok: true }; } } };
  assert.equal((await new Bridge([device], { receiptSink: async () => {} }).call('host', 'device.health', {})).error, 'ADMISSION_DENIED');
  const bridge = new Bridge([device], { admission: async () => true, receiptSink: async () => {} });
  assert.equal((await bridge.call('host', 'device.health', {})).ok, true);
  supported = [];
  assert.equal((await bridge.call('host', 'device.health', {})).error, 'CAPABILITY_UNAVAILABLE');
  supported = ['device.health'];
  const brokenReceipt = new Bridge([device], { admission: async () => true, receiptSink: async () => { throw Error('disk full'); } });
  assert.equal((await brokenReceipt.call('host', 'device.health', {})).error, 'RECEIPT_WRITE_FAILED');
  assert.equal(count, 1);
  assert.equal((await bridge.call('host', '__proto__', {})).error, 'UNKNOWN_CAPABILITY');
});

test('Runtime card admission is automatic-capable, hash-bound, and fail-closed before dispatch', async () => {
  let executed = 0;
  const cards = [];
  const card = { action:'tool.execution', taskId:'task-1', proofCommand:'bridge test', failureMode:'FAIL_CLOSED' };
  const bridge = new Bridge([{ id:'host', grants:['device.health'], adapter:{
    discover:async()=>['device.health'], execute:async()=>{ executed++; return {ok:true}; },
  }}], {
    complianceCardGate:async ({complianceCard})=>complianceCard?.taskId==='task-1'
      ? {valid:true,cardHash:digest(complianceCard),authority:'LEEWAY_RUNTIME_FABRIC'} : false,
    admission:async ({complianceCard})=>Boolean(complianceCard?.action==='tool.execution'),
    receiptSink:async evidence=>cards.push(evidence),
  });
  assert.equal(bridge.requiresComplianceCard,true);
  const denied=await bridge.call('host','device.health',{}, {complianceCard:{}});
  assert.equal(denied.error,'COMPLIANCE_CARD_INVALID');
  assert.equal(denied.operationMayHaveExecuted,false);
  assert.equal(executed,0);
  const accepted=await bridge.call('host','device.health',{}, {complianceCard:card});
  assert.equal(accepted.ok,true);
  assert.equal(accepted.operationMayHaveExecuted,true);
  assert.equal(executed,1);
  assert.equal(accepted.receipt.complianceCardHash,digest(card));
  assert.equal(accepted.receipt.complianceCardStatus,'VALID');
  assert.equal(accepted.receipt.complianceCardAuthority,'LEEWAY_RUNTIME_FABRIC');
  assert.equal(cards.length,3);
  assert.equal(cards[0].outcome,'BLOCKED');
  assert.equal(cards[1].outcome,'ADMITTED');
  assert.equal(cards[1].operationMayHaveExecuted,false);
  assert.equal(cards[1].complianceCardHash,digest(card));
  assert.equal(cards[1].complianceCardStatus,'VALID');
  assert.equal(cards[1].complianceCardAuthority,'LEEWAY_RUNTIME_FABRIC');
  assert.equal(cards[2].outcome,'PASS');
  assert.equal(cards[2].operationMayHaveExecuted,true);
  assert.equal(cards[2].complianceCardHash,digest(card));
  assert.equal(cards[2].complianceCardStatus,'VALID');
  assert.equal(cards[2].complianceCardAuthority,'LEEWAY_RUNTIME_FABRIC');
});

test('Runtime card result with a mismatched hash or authority cannot reach the adapter', async () => {
  let executed=0;
  const card={taskId:'bound-card'};
  const records=[];
  const bridge=new Bridge([{id:'host',grants:['device.health'],adapter:{
    discover:async()=>['device.health'],execute:async()=>{executed++;return {ok:true};},
  }}],{
    complianceCardGate:async()=>({valid:true,cardHash:digest(card),authority:'OTHER_AUTHORITY'}),
    admission:async()=>true,
    receiptSink:async receipt=>records.push(receipt),
  });
  const result=await bridge.call('host','device.health',{}, {complianceCard:card});
  assert.equal(result.error,'COMPLIANCE_CARD_INVALID');
  assert.equal(result.operationMayHaveExecuted,false);
  assert.equal(result.receipt.complianceCardStatus,'NOT_VALIDATED');
  assert.equal(executed,0);
  assert.equal(records.length,1);
  assert.equal(records[0].outcome,'BLOCKED');
});

test('post-dispatch failure remains linked to admission and preserves only a stable adapter code', async () => {
  const card={taskId:'failure-chain'};
  const records=[];
  const bridge=new Bridge([{id:'host',grants:['device.health'],adapter:{
    discover:async()=>['device.health'],execute:async()=>{throw new Error('VOICE_FABRIC_HTTP_503');},
  }}],{
    complianceCardGate:async()=>({valid:true,cardHash:digest(card),authority:'LEEWAY_RUNTIME_FABRIC'}),
    admission:async()=>true,
    receiptSink:async receipt=>records.push(receipt),
  });
  const result=await bridge.call('host','device.health',{}, {complianceCard:card});
  assert.equal(result.ok,false);
  assert.equal(result.error,'VOICE_FABRIC_HTTP_503');
  assert.equal(result.operationMayHaveExecuted,true);
  assert.equal(records.length,2);
  assert.equal(records[0].outcome,'ADMITTED');
  assert.equal(records[0].operationMayHaveExecuted,false);
  assert.equal(records[1].outcome,'FAILED');
  assert.equal(records[1].operationMayHaveExecuted,true);
  assert.equal(records[1].previousHash,records[0].sha256);
  assert.equal(records[1].complianceCardStatus,'VALID');
  for(const receipt of records){const{sha256,...body}=receipt;assert.equal(sha256,digest(body));}
});

test('trusted Runtime card provider is server-side and visible in operation receipts', async t => {
  const card = { taskId:'trusted-task', action:'service.health' };
  let providerContext;
  const records=[];
  const bridge = new Bridge([{id:'host',grants:['device.health'],adapter:{
    discover:async()=>['device.health'],execute:async()=>({state:'ready'}),
  }}], {
    complianceCardGate:async ({complianceCard})=>complianceCard?.taskId==='trusted-task'
      ? {valid:true,cardHash:digest(complianceCard),authority:'LEEWAY_RUNTIME_FABRIC'} : false,
    admission:async()=>true,
    receiptSink:async evidence=>records.push(evidence),
  });
  const server=createServer(bridge,{complianceCardProvider:async context=>{providerContext=context;return card;}});
  const client=new Client({name:'card-provider-test',version:'1'});
  const [clientTransport,serverTransport]=InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport),client.connect(clientTransport)]);
  t.after(async()=>{await client.close();await server.close();});
  const tools=await client.listTools();
  const health=tools.tools.find(tool=>tool.name==='device_health');
  assert.ok(health);
  assert.equal(Object.hasOwn(health.inputSchema.properties,'complianceCard'),false);
  const response=await client.callTool({name:'device_health',arguments:{deviceId:'host',arguments:{}}});
  const body=JSON.parse(response.content[0].text);
  assert.equal(body.ok,true);
  assert.equal(body.operationMayHaveExecuted,true);
  assert.equal(providerContext.deviceId,'host');
  assert.equal(providerContext.capability,'device.health');
  assert.equal(body.receipt.complianceCardStatus,'VALID');
  assert.equal(body.receipt.complianceCardAuthority,'LEEWAY_RUNTIME_FABRIC');
  assert.ok(records.every(record=>record.complianceCardStatus==='VALID'));
});

test('relay timeout and malformed envelope reject without hanging', async t => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  let mode = 'timeout';
  server.on('connection', socket => {
    socket.on('message', () => { if (mode === 'malformed') socket.send('not-json'); });
  });
  const relay = new RelayAdapter({ deviceId: 'test', token: 'test', url: `ws://127.0.0.1:${server.address().port}`, allowLoopbackTest: true, timeoutMs: 100 });
  await assert.rejects(relay.discover(), /RELAY_TIMEOUT/);
  mode = 'malformed';
  await assert.rejects(relay.discover(), /INVALID_RELAY_RESPONSE/);
});

test('existing relay wire contract, authentication failure, capability discovery and nested denial', async t => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  let commands = 0;
  server.on('connection', socket => {
    let authenticated = false;
    socket.on('message', raw => {
      const message = JSON.parse(raw.toString());
      if (message.type === 'hello') {
        assert.equal(message.role, 'client');
        assert.equal(message.deviceId, 'fold-test');
        authenticated = message.token === 'test-owner-token';
        socket.send(JSON.stringify({ type: authenticated ? 'hello-ack' : 'error' }));
      } else if (message.type === 'command') {
        assert.equal(authenticated, true);
        assert.ok(message.id);
        commands++;
        const result = message.capability === 'device.capabilities' ? { remoteQualified: ['device.health', 'voice.speak'] }
          : message.capability === 'voice.speak' ? { ok: false, error: 'VOICE_UNAVAILABLE' } : { ok: true, source: 'mock-phone' };
        socket.send(JSON.stringify({ type: 'result', id: message.id, capability: message.capability, ok: true, result }));
      }
    });
  });
  assert.throws(() => new RelayAdapter({ deviceId: 'fold-test', token: 'test-owner-token' }), /RELAY_URL_REQUIRED/);
  const options = { deviceId: 'fold-test', token: 'test-owner-token', url: `ws://127.0.0.1:${server.address().port}`, allowLoopbackTest: true, timeoutMs: 500 };
  const relay = new RelayAdapter(options);
  assert.deepEqual(await relay.discover(), ['device.health', 'voice.speak']);
  assert.equal((await relay.execute('device.health', {})).source, 'mock-phone');
  await assert.rejects(relay.execute('voice.speak', { text: 'test' }), /REMOTE_EXECUTION_DENIED/);
  await assert.rejects(new RelayAdapter({ ...options, token: 'wrong' }).discover(), /RELAY_REJECTED/);
  assert.equal(commands, 3);
  assert.throws(() => new RelayAdapter({ ...options, allowLoopbackTest: false }), /TLS_REQUIRED/);
});

test('bounded legacy Android capability list accepts only declared names and rejects malformed input', () => {
  const actualLegacy = '[device.health, device.info, device.capabilities, device.bluetooth.list-bonded, device.network.discover, device.receipts, model.status, model.inference, voice.status, voice.speak, agent.chat]';
  assert.deepEqual(parseRemoteQualified(actualLegacy), ['device.health', 'device.info', 'model.status', 'model.inference', 'voice.status', 'voice.speak']);
  assert.deepEqual(parseRemoteQualified(['device.health', 'device.health', 'device.unsupported']), ['device.health']);
  assert.deepEqual(parseRemoteQualified('[]'), []);
  assert.deepEqual(parseRemoteQualified('[ device.health ]'), ['device.health']);
  for (const malformed of [null, {}, true, 'device.health', '[device.health,]', '[,device.health]', '["device.health"]', '[device.health; process.exit()]', '[device.health\n]', '[[device.health]]', '[device.health,,model.status]', '[device.health]suffix', ['device.health', 42], ['device.health', ''], Array(257).fill('device.health'), '[' + 'a'.repeat(16384) + ']']) {
    assert.throws(() => parseRemoteQualified(malformed), /INVALID_CAPABILITY_RESPONSE/);
  }
});

test('legacy serialized discovery supports governed bridge invocation over mock relay', async t => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  server.on('connection', socket => socket.on('message', raw => {
    const message = JSON.parse(raw.toString());
    if (message.type === 'hello') socket.send(JSON.stringify({ type: 'hello-ack' }));
    else if (message.type === 'command') socket.send(JSON.stringify({ type: 'result', id: message.id, capability: message.capability, ok: true,
      result: message.capability === 'device.capabilities' ? { remoteQualified: '[device.health, model.status]', capabilities: [] } : { remote: {}, model: {}, voice: {} } }));
  }));
  const adapter = new RelayAdapter({ deviceId: 'legacy-fold', token: 'test', url: `ws://127.0.0.1:${server.address().port}`, allowLoopbackTest: true });
  const bridge = new Bridge([{ id: 'legacy-fold', grants: ['device.health', 'device.ui.tap'], adapter }], { admission: async () => true, receiptSink: async () => {} });
  assert.equal((await bridge.call('legacy-fold', 'device.health', {})).ok, true);
  assert.equal((await bridge.call('legacy-fold', 'device.ui.tap', { x: 1, y: 1 })).error, 'CAPABILITY_UNAVAILABLE');
});

test('desktop adapter bounds file reads and rejects reserved device paths', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-files-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const adapter = new DesktopAdapter(root);
  await fs.writeFile(path.join(root, 'large.txt'), 'x'.repeat(65537));
  await assert.rejects(adapter.execute('device.files.read', { path: 'large.txt' }), /FILE_TOO_LARGE/);
  await assert.rejects(adapter.execute('device.files.read', { path: 'NUL' }), /INVALID_PATH/);
});

test('desktop adapter rejects an existing hardlinked file when the host permits a fixture', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-links-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const adapter = new DesktopAdapter(root);
  await fs.writeFile(path.join(root, 'original.txt'), 'x');
  try {
    await fs.link(path.join(root, 'original.txt'), path.join(root, 'hardlink.txt'));
  } catch (error) {
    // Android/Termux may deny link(2) before the adapter can inspect a fixture.
    // Report the missing test coverage; never treat setup failure as a passed defense.
    if (process.platform === 'android' && ['EACCES', 'EPERM'].includes(error.code)) {
      t.skip(`Android denied hardlink fixture creation (${error.code}); adapter hardlink defense remains unverified on this host`);
      return;
    }
    throw error;
  }
  assert.ok((await fs.lstat(path.join(root, 'hardlink.txt'))).nlink > 1);
  await assert.rejects(adapter.execute('device.files.read', { path: 'hardlink.txt' }), /LINK_NOT_ALLOWED/);
});

test('MCP screenshot uses native image content once, preserves full result hash, rejects invalid media', async t => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jp1sAAAAASUVORK5CYII=';
  let capture = { ok: true, mimeType: 'image/png', width: 1, height: 1, base64: png };
  const bridge = new Bridge([{ id: 'screen-device', grants: ['device.screen.capture', 'device.health'], adapter: {
    discover: async () => ['device.screen.capture', 'device.health'], execute: async () => capture,
  } }], { admission: async () => true, receiptSink: async () => {} });
  const server = createServer(bridge);
  const client = new Client({ name: 'screen-test', version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  t.after(async () => { await client.close(); await server.close(); });
  const call = name => client.callTool({ name, arguments: { deviceId: 'screen-device', arguments: {} } });
  const result = await call('device_screen_capture');
  assert.equal(result.isError, undefined);
  assert.equal(result.content.length, 2);
  assert.deepEqual(result.content[1], { type: 'image', mimeType: 'image/png', data: png });
  assert.ok(!result.content[0].text.includes(png));
  const metadata = JSON.parse(result.content[0].text);
  assert.equal(metadata.receipt.resultHash, digest(capture));
  assert.equal(metadata.result.width, 1);
  assert.ok(!('base64' in metadata.result));
  assert.ok(!(await call('device_health')).content.some(c => c.type === 'image'));
  for (const changes of [
    { mimeType: 'image/svg+xml' }, { base64: 'not valid base64' }, { base64: '' },
    { base64: 'SGVsbG8=' }, { base64: png + '=' }, { width: 0 }, { height: 32769 },
    { base64: 'A'.repeat(8 * 1024 * 1024 + 4) }, { mimeType: 'image/jpeg' },
  ]) {
    capture = { ok: true, mimeType: 'image/png', width: 1, height: 1, base64: png, ...changes };
    const bad = await call('device_screen_capture');
    assert.equal(bad.isError, true);
    assert.ok(bad.content.every(c => c.type === 'text'));
    const failure = JSON.parse(bad.content[0].text);
    assert.equal(failure.error, 'INVALID_SCREEN_IMAGE');
    assert.equal(failure.receipt.resultHash, digest(capture));
    assert.ok(!Object.hasOwn(failure, 'result'));
  }
});
