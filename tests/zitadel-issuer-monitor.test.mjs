/* LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.IDENTITY.METADATA.CI
TAG: LEEWAY.ZITADEL.METADATA_MONITOR.SOURCE.TEST.20261121
5WH: WHAT=Prove old issuer scheduled check is retired and new monitor is fail-closed.
WHY=Stop failing status checks for a retired identity endpoint.
WHO=Creator-authorized outside source contributor, not Agent Lee or Veritas.
WHERE=tests/zitadel-issuer-monitor.test.mjs.
WHEN=2026-11-21.
HOW=Read repository workflow sources; no token issuance or network probes.
LICENSE=Existing repository terms.
*/
import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
const old=new URL("../.github/workflows/pocket-id-public-qualification.yml",import.meta.url);
const current=new URL("../.github/workflows/zitadel-public-qualification.yml",import.meta.url);
test("retired Pocket ID scheduler is absent",()=>{
 assert.equal(existsSync(old),false);
});
test("current issuer monitor requires configured owner binding",()=>{
 const s=readFileSync(current,"utf8");
 assert.match(s,/vars\.LEEWAY_MCP_AUTH_ISSUER/);
 assert.match(s,/BLOCKED: configure approved LEEWAY_MCP_AUTH_ISSUER/);
 assert.match(s,/if d\.get\('issuer'\) != issuer/);
 assert.match(s,/jwks_uri/);
 assert.match(s,/Discovery only\. No token, principal, owner scope, Formula or execution admission verified/);
 assert.doesNotMatch(s,/LEEWAY_POCKET_ID_PUBLIC_ISSUER/);
});


import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("retired identity identifiers cannot return to active source",()=>{
  const root=fileURLToPath(new URL("../",import.meta.url));

  const patterns=[
    "*.mjs","*.cjs","*.js","*.ts","*.tsx",
    "*.ps1","*.sh","*.yaml","*.yml",
    "*.json","*.toml","*.xml","*.html",
    "*.kt","*.swift","*.gradle","*.kts",
    "Dockerfile","*.env","*.env.example"
  ];

  // Exact immutable historical evidence exception.
  // This is not an exclusion of the evidence directory.
  const historical=
    "evidence/DEVICE-BRIDGE-PR77-ENGINEERING-LOOP-20261027.json";

  const original=spawnSync("git",[
    "rev-parse",":"+historical
  ],{cwd:root,encoding:"utf8"});

  assert.equal(original.status,0);
  assert.equal(
    original.stdout.trim(),
    "0b14781de06e33d7ddabfa6e2059008470f93d3f",
    "Historical evidence identity changed"
  );

  const excluded=[
    ":(exclude)tests/zitadel-issuer-monitor.test.mjs",
    ":(exclude)"+historical
  ];

  const content=spawnSync("git",[
    "grep","--cached","-I","-l","-i","-E",
    "pocket[-_ ]?id","--",...patterns,...excluded
  ],{cwd:root,encoding:"utf8"});

  assert.ok(
    [0,1].includes(content.status),
    "Source identifier scan failed"
  );

  assert.equal(
    content.stdout.trim(),"",
    "Retired identifier found:\n"+content.stdout
  );

  const names=spawnSync("git",[
    "ls-files","-z","--",...patterns
  ],{cwd:root,encoding:"utf8"});

  assert.equal(names.status,0);

  const retiredNames=names.stdout.split("\0")
    .filter(name=>/pocket[-_ ]?id/i.test(name));

  assert.deepEqual(retiredNames,[]);
});