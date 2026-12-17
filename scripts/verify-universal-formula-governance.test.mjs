/*
LEEWAY HEADER — DO NOT REMOVE
DISCOVERY_PIPELINE: Voice → Intent → Location → Vertical → Ranking → Render
REGION: LEEWAY.GOVERNANCE.FORMULA
TAG: LEEWAY.GOVERNANCE.FORMULA.DOCUMENT_REGRESSION
5WH:
WHAT = Regression-test the existing mandatory governance documentation verifier.
WHY = Reject missing, altered, duplicated, and marker-only law without changing canonical memory.
WHO = LEEWAY-DEVICE-BRIDGE maintainers under LeeWay Standards.
WHERE = scripts/verify-universal-formula-governance.test.mjs
WHEN = 2026-12-14.
HOW = Copy existing documents into temporary Git fixtures and invoke the actual verifier.
LICENSE: Existing repository terms remain unchanged.
*/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const source = fileURLToPath(new URL('../', import.meta.url));
const verifier = path.join(source, 'scripts', 'verify-universal-formula-governance.mjs');
const begin = '<!-- LEEWAY UNIVERSAL FORMULA GOVERNANCE BEGIN -->';
const end = '<!-- LEEWAY UNIVERSAL FORMULA GOVERNANCE END -->';
const required = ['README.md','AGENTS.md','AGENT.md','ACTIONS.md','CONTRACTS.md','CONTRIBUTING.md','MEMORY.md'];

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'leeway-formula-governance-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  execFileSync('git', ['init','-q'], { cwd });
  for (const file of required) fs.copyFileSync(path.join(source,file),path.join(cwd,file));
  execFileSync('git',['add','--',...required],{cwd});
  const edit = (file, transform) => {
    const target = path.join(cwd,file);
    fs.writeFileSync(target,transform(fs.readFileSync(target,'utf8')));
  };
  const run = () => {
    const result = spawnSync(process.execPath,[verifier],{cwd,encoding:'utf8'});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout);
    return { ...result, report };
  };
  return { edit, run };
}
function denied(result, message) {
  assert.equal(result.status,1);
  assert.equal(result.report.documentationGate,'FAIL');
  assert.match(result.stderr,message);
}
test('unchanged candidate documents pass',t=>{
  const {run}=fixture(t);
  const result=run();
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.report.documentationGate,'PASS');
  assert.equal(result.report.documentsChecked,required.length);
});
test('marker-only governance is rejected',t=>{
  const {edit,run}=fixture(t);
  edit('README.md',text=>text.slice(0,text.indexOf(begin))+begin+'\nLEEWAY-FORMULA-v1.0\n'+end+text.slice(text.indexOf(end)+end.length));
  denied(run(),/INVALID_GOVERNANCE: README\.md/);
});
test('substantively altered governance is rejected',t=>{
  const {edit,run}=fixture(t);
  edit('AGENTS.md',text=>text.replace('No application may bypass applicable Formula governance','An application may bypass applicable Formula governance'));
  denied(run(),/INVALID_GOVERNANCE: AGENTS\.md/);
});
test('duplicated marker is rejected',t=>{
  const {edit,run}=fixture(t);
  edit('CONTRACTS.md',text=>text+'\n'+begin);
  denied(run(),/INVALID_GOVERNANCE: CONTRACTS\.md/);
});
test('modified pinned Memory Authority cannot become the reference',t=>{
  const {edit,run}=fixture(t);
  edit('MEMORY.md',text=>text+'\nchanged fixture\n');
  denied(run(),/CANONICAL_GOVERNANCE_REFERENCE_INVALID/);
});
