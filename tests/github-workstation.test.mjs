import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { acquireGitHubRepository, inspectGitHubRepository, parseGitHubRepositoryUrl } from '../operator/github-workstation.mjs';

const SHA = '0123456789abcdef0123456789abcdef01234567';

function json(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
}

function githubFetch(url) {
  const value = String(url);
  if (value.endsWith('/repos/acme/project')) return json({
    owner: { login: 'acme' }, name: 'project', default_branch: 'main', archived: false,
    fork: false, description: 'A qualified fixture', updated_at: '2026-12-03T00:00:00Z', language: 'JavaScript',
    license: { spdx_id: 'MIT', name: 'MIT License' },
  });
  if (value.includes(`/commits/${SHA}`) || value.endsWith('/commits/main')) return json({ sha: SHA });
  if (value.endsWith('/license')) return json({ license: { spdx_id: 'MIT', name: 'MIT License' }, html_url: 'https://github.com/acme/project/blob/main/LICENSE' });
  if (value.includes('/contents?ref=')) return json([{ name: 'LICENSE', type: 'file' }, { name: 'package.json', type: 'file' }]);
  throw new Error(`unexpected URL ${value}`);
}

test('GitHub repository URLs are canonicalized and reject non-HTTPS sources', () => {
  assert.deepEqual(parseGitHubRepositoryUrl('https://github.com/acme/project.git'), {
    owner: 'acme', repo: 'project', apiPath: '/repos/acme/project',
    cloneUrl: 'https://github.com/acme/project.git', canonicalUrl: 'https://github.com/acme/project',
  });
  assert.throws(() => parseGitHubRepositoryUrl('http://github.com/acme/project'), /GITHUB_REPOSITORY_URL_INVALID/);
  assert.throws(() => parseGitHubRepositoryUrl('https://github.com/acme/project?token=secret'), /GITHUB_REPOSITORY_URL_INVALID/);
});

test('inspection resolves the exact commit and MIT qualification without executing source', async () => {
  const result = await inspectGitHubRepository({ repoUrl: 'https://github.com/acme/project', revision: SHA, fetchImpl: githubFetch });
  assert.equal(result.source.resolvedRevision, SHA);
  assert.equal(result.source.licenseSpdx, 'MIT');
  assert.equal(result.qualification.state, 'SOURCE_QUALIFICATION_READY');
  assert.deepEqual(result.source.rootFiles, ['LICENSE', 'package.json']);
  assert.equal(result.buildState, 'NOT_BUILT');
});

function fakeSpawn(executable, args) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = () => {};
  setImmediate(async () => {
    if (args[0] === 'clone') await fs.mkdir(args.at(-1), { recursive: true });
    if (args.includes('rev-parse')) child.stdout.emit('data', Buffer.from(`${SHA}\n`));
    child.emit('close', 0);
  });
  return child;
}

test('acquisition creates a source-pinned Workstation manifest and does not build it', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-workstation-'));
  try {
    const result = await acquireGitHubRepository({
      workspaceRoot: root,
      repoUrl: 'https://github.com/acme/project',
      revision: SHA,
      fetchImpl: githubFetch,
      spawnImpl: fakeSpawn,
    });
    assert.equal(result.state, 'SOURCE_ACQUIRED');
    assert.equal(result.buildState, 'NOT_BUILT');
    assert.equal(result.hostingState, 'NOT_CONFIGURED');
    const manifestPath = path.join(root, result.sourcePath, 'workstation.json');
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    assert.equal(manifest.source.revision, SHA);
    assert.equal(manifest.source.licenseSpdx, 'MIT');
    assert.equal(manifest.permissions, 'NOT_ADMITTED');
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('acquisition rejects a repository that is not source-qualified', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-workstation-'));
  try {
    const inspection = {
      repository: { owner: 'acme', name: 'closed', canonicalUrl: 'https://github.com/acme/closed', cloneUrl: 'https://github.com/acme/closed.git' },
      source: { resolvedRevision: SHA, licenseSpdx: 'NOASSERTION' },
      qualification: { state: 'SOURCE_QUALIFICATION_BLOCKED' },
    };
    await assert.rejects(() => acquireGitHubRepository({ workspaceRoot: root, repoUrl: inspection.repository.canonicalUrl, inspection }), /WORKSTATION_SOURCE_NOT_QUALIFIED/);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
