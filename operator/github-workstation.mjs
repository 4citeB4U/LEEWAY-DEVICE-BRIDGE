/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.WORKSTATION.GITHUB
TAG: LEEWAY.WORKSTATION.GITHUB.ACQUISITION.V1
WHAT: Source-pinned GitHub repository inspection and owner-admitted acquisition.
WHY: Give the existing Master Tablet a real GitHub-to-Workstation source gate.
HOW: GitHub metadata -> license/revision qualification -> isolated source checkout.
AUTHORITY: Runtime admission, Formula, Veritas and owner consent remain external gates.
*/
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';

const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);
const API_HOST = 'api.github.com';
const MAX_JSON_BYTES = 1024 * 1024;
const MIT_SPDX = 'MIT';

function text(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function safeRevision(value) {
  const revision = text(value);
  if (!revision || revision.length > 128 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(revision) || revision.includes('..')) {
    throw new Error('GITHUB_REVISION_INVALID');
  }
  return revision;
}

export function parseGitHubRepositoryUrl(input) {
  let url;
  try { url = new URL(input); } catch { throw new Error('GITHUB_REPOSITORY_URL_INVALID'); }
  if (url.protocol !== 'https:' || !GITHUB_HOSTS.has(url.hostname.toLowerCase()) || url.username || url.password || url.search || url.hash) {
    throw new Error('GITHUB_REPOSITORY_URL_INVALID');
  }
  const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length !== 2 || !/^[A-Za-z0-9_.-]{1,100}$/.test(parts[0]) || !/^[A-Za-z0-9_.-]{1,100}(?:\.git)?$/.test(parts[1])) {
    throw new Error('GITHUB_REPOSITORY_URL_INVALID');
  }
  const repo = parts[1].replace(/\.git$/, '');
  return Object.freeze({
    owner: parts[0],
    repo,
    apiPath: `/repos/${encodeURIComponent(parts[0])}/${encodeURIComponent(repo)}`,
    cloneUrl: `https://github.com/${encodeURIComponent(parts[0])}/${encodeURIComponent(repo)}.git`,
    canonicalUrl: `https://github.com/${parts[0]}/${repo}`,
  });
}

async function boundedJson(response, maxBytes = MAX_JSON_BYTES) {
  if (!response?.ok) throw new Error('GITHUB_API_REQUEST_FAILED');
  const type = response.headers?.get?.('content-type') || '';
  if (!/^application\/json(?:\s*;|$)/i.test(type)) throw new Error('GITHUB_API_JSON_REQUIRED');
  const length = Number(response.headers?.get?.('content-length') || 0);
  if (Number.isFinite(length) && length > maxBytes) throw new Error('GITHUB_API_RESPONSE_TOO_LARGE');
  const reader = response.body?.getReader?.();
  if (!reader) {
    const value = await response.json();
    return value;
  }
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBytes) throw new Error('GITHUB_API_RESPONSE_TOO_LARGE');
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new Error('GITHUB_API_RESPONSE_INVALID'); }
}

async function githubJson(url, { fetchImpl = globalThis.fetch, token = null } = {}) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== API_HOST) throw new Error('GITHUB_API_ENDPOINT_INVALID');
  const headers = {
    accept: 'application/vnd.github+json',
    'user-agent': 'LeeWay-Device-Bridge-Workstation/1.0',
  };
  if (text(token)) headers.authorization = `Bearer ${text(token)}`;
  const response = await fetchImpl(parsed, { redirect: 'error', headers, signal: AbortSignal.timeout(15000) });
  return boundedJson(response);
}

function sourceFileNames(contents) {
  return Array.isArray(contents)
    ? contents.filter(item => item && item.type === 'file' && typeof item.name === 'string').map(item => item.name).slice(0, 100)
    : [];
}

function qualification({ licenseSpdx, archived, revision }) {
  const license = licenseSpdx === MIT_SPDX ? 'QUALIFIED_MIT' : (licenseSpdx ? 'LICENSE_NOT_APPROVED' : 'LICENSE_NOT_FOUND');
  const state = license === 'QUALIFIED_MIT' && archived !== true && typeof revision === 'string' ? 'SOURCE_QUALIFICATION_READY' : 'SOURCE_QUALIFICATION_BLOCKED';
  return Object.freeze({ state, license, archived: archived === true, exactRevision: typeof revision === 'string' });
}

export async function inspectGitHubRepository({ repoUrl, revision = null, token = null, fetchImpl = globalThis.fetch } = {}) {
  const repo = parseGitHubRepositoryUrl(repoUrl);
  const metadata = await githubJson(`https://${API_HOST}${repo.apiPath}`, { fetchImpl, token });
  const selectedRevision = revision ? safeRevision(revision) : metadata.default_branch;
  const commit = await githubJson(`https://${API_HOST}${repo.apiPath}/commits/${encodeURIComponent(selectedRevision)}`, { fetchImpl, token });
  const license = await githubJson(`https://${API_HOST}${repo.apiPath}/license`, { fetchImpl, token }).catch(() => null);
  const contents = await githubJson(`https://${API_HOST}${repo.apiPath}/contents?ref=${encodeURIComponent(selectedRevision)}`, { fetchImpl, token }).catch(() => []);
  const resolvedRevision = text(commit.sha);
  if (!resolvedRevision || !/^[a-f0-9]{40}$/i.test(resolvedRevision)) throw new Error('GITHUB_COMMIT_SHA_INVALID');
  const licenseSpdx = text(license?.license?.spdx_id) || text(metadata?.license?.spdx_id) || null;
  const result = {
    schema: 'leeway.workstation.github-inspection.v1',
    repository: {
      owner: metadata.owner?.login || repo.owner,
      name: metadata.name || repo.repo,
      canonicalUrl: repo.canonicalUrl,
      cloneUrl: repo.cloneUrl,
      description: typeof metadata.description === 'string' ? metadata.description.slice(0, 1000) : null,
      defaultBranch: text(metadata.default_branch),
      archived: metadata.archived === true,
      fork: metadata.fork === true,
      updatedAt: text(metadata.updated_at),
      language: text(metadata.language),
    },
    source: {
      requestedRevision: revision ? safeRevision(revision) : null,
      resolvedRevision,
      licenseSpdx,
      licenseName: text(license?.license?.name) || text(metadata?.license?.name) || null,
      licenseUrl: license?.html_url || null,
      rootFiles: sourceFileNames(contents),
      sourceAvailable: true,
    },
    qualification: qualification({ licenseSpdx, archived: metadata.archived === true, revision: resolvedRevision }),
    authority: 'SOURCE_INSPECTION_ONLY',
    buildState: 'NOT_BUILT',
    hostingState: 'NOT_CONFIGURED',
  };
  return Object.freeze(result);
}

function digestFile(value) {
  return createHash('sha256').update(value).digest('hex');
}

async function realWorkspace(root) {
  const resolved = await fs.realpath(root).catch(() => { throw new Error('WORKSTATION_WORKSPACE_REQUIRED'); });
  const stat = await fs.stat(resolved);
  if (!stat.isDirectory()) throw new Error('WORKSTATION_WORKSPACE_REQUIRED');
  return resolved;
}

function safeSlug(value) {
  return value.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 96) || 'repository';
}

function runGit(cwd, args, spawnImpl = spawn) {
  return new Promise((resolve, reject) => {
    const child = spawnImpl(process.platform === 'win32' ? 'git.exe' : 'git', args, { cwd, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk.toString('utf8'); if (stdout.length > 65536) child.kill(); });
    child.stderr.on('data', chunk => { stderr += chunk.toString('utf8'); if (stderr.length > 65536) child.kill(); });
    child.on('error', () => reject(new Error('GIT_PROCESS_FAILED')));
    child.on('close', code => code === 0 ? resolve({ stdout, stderr }) : reject(new Error('GIT_COMMAND_FAILED')));
  });
}

export async function acquireGitHubRepository({ workspaceRoot, repoUrl, revision, inspection = null, token = null, fetchImpl = globalThis.fetch, spawnImpl = spawn } = {}) {
  const root = await realWorkspace(workspaceRoot);
  const inspected = inspection || await inspectGitHubRepository({ repoUrl, revision, token, fetchImpl });
  if (inspected.qualification?.state !== 'SOURCE_QUALIFICATION_READY' || inspected.source?.licenseSpdx !== MIT_SPDX) {
    throw new Error('WORKSTATION_SOURCE_NOT_QUALIFIED');
  }
  const sourceRevision = inspected.source.resolvedRevision;
  const targetParent = path.join(root, 'workstations');
  await fs.mkdir(targetParent, { recursive: true });
  const target = path.join(targetParent, `${safeSlug(`${inspected.repository.owner}-${inspected.repository.name}`)}-${sourceRevision.slice(0, 12)}`);
  const relativeTarget = path.relative(root, target);
  if (!relativeTarget || relativeTarget.startsWith('..') || path.isAbsolute(relativeTarget)) throw new Error('WORKSTATION_TARGET_OUTSIDE_WORKSPACE');
  try {
    await fs.lstat(target);
    return { schema: 'leeway.workstation.github-acquisition.v1', state: 'SOURCE_ALREADY_ACQUIRED', sourceRevision, sourcePath: relativeTarget, inspection: inspected, buildState: 'NOT_BUILT', hostingState: 'NOT_CONFIGURED' };
  } catch (error) { if (error.code !== 'ENOENT') throw new Error('WORKSTATION_TARGET_UNAVAILABLE'); }
  await runGit(root, ['clone', '--filter=blob:none', '--no-checkout', '--depth', '1', inspected.repository.cloneUrl, target], spawnImpl);
  try {
    await runGit(root, ['-C', target, 'fetch', '--depth', '1', 'origin', sourceRevision], spawnImpl);
    await runGit(root, ['-C', target, 'checkout', '--detach', sourceRevision], spawnImpl);
    const resolved = (await runGit(root, ['-C', target, 'rev-parse', 'HEAD'], spawnImpl)).stdout.trim();
    if (resolved.toLowerCase() !== sourceRevision.toLowerCase()) throw new Error('WORKSTATION_REVISION_MISMATCH');
    const manifest = {
      schema: 'leeway.workstation.manifest.v1',
      workstationId: `${inspected.repository.owner}/${inspected.repository.name}@${sourceRevision}`,
      source: { repository: inspected.repository.canonicalUrl, revision: sourceRevision, licenseSpdx: inspected.source.licenseSpdx, sourcePath: relativeTarget },
      sourceDigest: digestFile(JSON.stringify({ repository: inspected.repository.canonicalUrl, revision: sourceRevision, licenseSpdx: inspected.source.licenseSpdx })),
      buildState: 'NOT_BUILT', hostingState: 'NOT_CONFIGURED', permissions: 'NOT_ADMITTED', persistentState: 'NOT_BOUND',
    };
    await fs.writeFile(path.join(target, 'workstation.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    return { schema: 'leeway.workstation.github-acquisition.v1', state: 'SOURCE_ACQUIRED', sourceRevision, sourcePath: relativeTarget, manifest, inspection: inspected, buildState: 'NOT_BUILT', hostingState: 'NOT_CONFIGURED' };
  } catch (error) {
    await fs.rm(target, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}
