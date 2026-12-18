/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.TEST_FIXTURES.SKILL_SOURCE
TAG: TEST.FIXTURE.MANDATORY_SKILL_SOURCE.V1
5WH:
WHAT = Build a synthetic, reference-only Agent Skills source for HTTP MCP tests.
WHY = Exercise mandatory bootstrap without adding a fake device to the Bridge device inventory.
WHO = LeeWay Device Bridge maintainers and CI.
WHERE = tests/mcp/skill-source-fixture.mjs
WHEN = 2026-12-18
HOW = Temporary skill folders, canonical policy manifest, and DesktopAdapter skill catalog.
*/
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DesktopAdapter } from '../../apps/desktop/adapter.mjs';

export const REQUIRED_SKILL_IDS = [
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

export async function createSkillSource(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-http-skill-source-'));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }));
  const workspace = path.join(root, 'workspace');
  const skillsRoot = path.join(root, 'skills');
  const configRoot = path.join(root, 'config');
  await Promise.all([fs.mkdir(workspace), fs.mkdir(skillsRoot), fs.mkdir(configRoot)]);
  await fs.writeFile(path.join(root, 'AGENTS.md'), '# Test Agent Skills instructions');
  await fs.writeFile(path.join(root, 'MEMORY.md'), '# Test Agent Skills memory');
  for (const skillId of REQUIRED_SKILL_IDS) {
    const dir = path.join(skillsRoot, skillId);
    await fs.mkdir(dir);
    await fs.writeFile(path.join(dir, 'SKILL.md'),
      `---\nname: ${skillId}\ndescription: Synthetic mandatory bootstrap fixture\n---\n# ${skillId}\n\nReference-only test content.`);
  }
  await fs.writeFile(path.join(configRoot, 'mandatory-skill-bootstrap.v1.json'), JSON.stringify({
    policy_id: 'LEEWAY.MANDATORY.SKILL.BOOTSTRAP.V1',
    schema_version: '1.0.0',
    mandatory_skill_ids: REQUIRED_SKILL_IDS,
  }));
  return {
    id: 'agent-skills-reference-source',
    grants: ['skills.list', 'skills.read'],
    adapter: new DesktopAdapter(workspace, { skillsRoot }),
  };
}
