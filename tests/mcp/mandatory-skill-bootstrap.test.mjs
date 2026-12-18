/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.MCP.SKILL_BOOTSTRAP
TAG: TEST.MCP.MANDATORY_SKILL_BOOTSTRAP.V1
5WH:
WHAT = Verify Device Bridge MCP requires the mandatory LeeWay skill core before other tools.
WHY = Prevent a Device Bridge connection from bypassing Standards and skill inheritance.
WHO = LeeWay Device Bridge maintainers and independent test harness.
WHERE = tests/mcp/mandatory-skill-bootstrap.test.mjs
WHEN = 2026-12-18
HOW = Use an isolated synthetic skill catalog, MCP in-memory transport, and fail-closed assertions.
AUTHORITY: LeeWay Standards; test only, no production authority.
LICENSE: MIT
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { DesktopAdapter } from '../../apps/desktop/adapter.mjs';
import { Bridge } from '../../packages/protocol/index.mjs';
import { createServer } from '../../apps/desktop/mcp-server.mjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

const requiredSkillIds = [
  'moe-skill-master',
  'leeway-engineering-master',
  'leeway-standards-enforcer',
  'leeway-engineering-header',
  'leeway-dialect-and-executive-presence',
  'leeway-agent-operating-loop',
  'leeway-human-conversation',
  'leeway-og-expressive-identity',
  'leeway-skill-orchestrator',
];

test('production Device Bridge MCP blocks tools until all mandatory skills are read', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-mandatory-skill-bootstrap-'));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }));
  const workspace = path.join(root, 'workspace');
  const skillsRoot = path.join(root, 'skills');
  await fs.mkdir(workspace);
  await fs.mkdir(skillsRoot);
  await fs.writeFile(path.join(root, 'AGENTS.md'), '# Test Agent Skills instructions');
  await fs.writeFile(path.join(root, 'MEMORY.md'), '# Test Agent Skills memory');
  for (const skillId of requiredSkillIds) {
    const dir = path.join(skillsRoot, skillId);
    await fs.mkdir(dir);
    await fs.writeFile(path.join(dir, 'SKILL.md'),
      `---\nname: ${skillId}\ndescription: Mandatory test skill\n---\n# ${skillId}\n\nSynthetic bootstrap fixture.`);
  }
  const configRoot = path.join(root, 'config');
  await fs.mkdir(configRoot);
  await fs.writeFile(path.join(configRoot, 'mandatory-skill-bootstrap.v1.json'), JSON.stringify({
    policy_id: 'LEEWAY.MANDATORY.SKILL.BOOTSTRAP.V1',
    schema_version: '1.0.0',
    mandatory_skill_ids: requiredSkillIds,
  }));

  const adapter = new DesktopAdapter(workspace, { skillsRoot });
  const device = { id: 'agent-skills-host', grants: ['skills.list', 'skills.read', 'device.health'], adapter };
  const bridge = new Bridge([device], {
    admission: async () => true,
    receiptSink: async () => {},
  });
  const server = createServer(bridge, { requireMandatorySkillBootstrap: true });
  const client = new Client({ name: 'mandatory-skill-bootstrap-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  t.after(async () => { await client.close(); await server.close(); });
  await server.connect(serverTransport);
  await client.connect(clientTransport);

  const premature = await client.callTool({ name: 'device_health', arguments: { deviceId: device.id, arguments: {} } });
  assert.equal(JSON.parse(premature.content[0].text).error, 'LEEWAY_SKILL_BOOTSTRAP_REQUIRED');

  const bootstrap = await client.callTool({ name: 'leeway_skill_bootstrap', arguments: {} });
  const bootstrapData = JSON.parse(bootstrap.content[0].text);
  assert.equal(bootstrapData.state, 'BOOTSTRAP_LOADED', JSON.stringify(bootstrapData));
  assert.deepEqual(bootstrapData.loadedSkillIds.sort(), requiredSkillIds.slice().sort());
  assert.equal(bootstrapData.sourceReadState, 'READ_BACK_HASH_VERIFIED');
  assert.match(bootstrapData.policySha256, /^[a-f0-9]{64}$/);
  assert.equal(bootstrapData.rootInstructionReadState, 'READ_BACK_HASHED');
  assert.deepEqual(bootstrapData.rootInstructions.map(item => item.path), ['AGENTS.md', 'MEMORY.md', 'DEVICE_BRIDGE/AGENTS.md']);
  assert.ok(bootstrapData.rootInstructions.every(item => /^[a-f0-9]{64}$/.test(item.sha256)));
  assert.equal(bootstrapData.workflowExecuted, false);
  for (const skill of bootstrapData.skills) {
    assert.ok(requiredSkillIds.includes(skill.skillId));
    assert.match(skill.content, new RegExp(`name: ${skill.skillId}`));
    assert.match(skill.sha256, /^[a-f0-9]{64}$/);
  }

  const allowed = await client.callTool({ name: 'device_health', arguments: { deviceId: device.id, arguments: {} } });
  const allowedData = JSON.parse(allowed.content[0].text);
  assert.notEqual(allowedData.error, 'LEEWAY_MANDATORY_SKILLS_NOT_LOADED');
  assert.notEqual(allowedData.error, 'LEEWAY_SKILL_BOOTSTRAP_REQUIRED');
});
