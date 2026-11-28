/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.REPLAY.CONCURRENT.TEST
TAG: LEEWAY.CANONICAL.PROVIDER.ATOMIC.ACQUISITION
WHAT: Qualify concurrent nonce consumption.
WHY: Prevent simultaneous duplicate admission.
AUTHORITY: Isolated engineering qualification.
*/

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  mkdtempSync,
  rmSync,
  readFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

import {
  ConsentReplayGuard
} from '../../operator/trusted-issuer-registry.mjs';

const providerUrl = new URL(
  '../../operator/trusted-issuer-registry.mjs',
  import.meta.url
).href;

function ledgerFixture(t) {
  const directory = mkdtempSync(
    join(tmpdir(), 'leeway-concurrent-replay-')
  );

  t.after(() => rmSync(directory, {
    recursive: true,
    force: true
  }));

  return join(directory, 'replay.jsonl');
}

function worker(t, ledger, key, expiresAt) {

  const program = `
    import { ConsentReplayGuard } from
      ${JSON.stringify(providerUrl)};

    const guard = new ConsentReplayGuard({
      stateFilePath: process.argv[1],
      pruneIntervalMs: 600000
    });

    process.stdin.resume();

    process.stdin.once('data', () => {
      try {
        const consumed = guard.consume(
          process.argv[2],
          Number(process.argv[3])
        );

        console.log(
          'RESULT=' + String(consumed === true)
        );

        process.stdin.pause();
      } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
        process.stdin.pause();
      }
    });

    console.log('READY');
  `;

  const child = spawn(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      program,
      ledger,
      key,
      String(expiresAt)
    ],
    {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    }
  );

  t.after(() => {
    if (child.exitCode === null) {
      child.kill();
    }
  });

  let stdout = '';
  let stderr = '';

  let markReady;
  let rejectReady;

  const ready = new Promise((resolve, reject) => {
    markReady = resolve;
    rejectReady = reject;
  });

  child.stdout.on('data', chunk => {
    stdout += chunk.toString();

    if (stdout.includes('READY')) {
      markReady();
    }
  });

  child.stderr.on('data', chunk => {
    stderr += chunk.toString();
  });

  const done = new Promise((resolve, reject) => {

    child.once('error', error => {
      rejectReady(error);
      reject(error);
    });

    child.once('close', code => {

      if (!stdout.includes('READY')) {
        rejectReady(new Error(
          'WORKER_NOT_READY: ' + stderr
        ));
      }

      if (code !== 0) {
        return reject(new Error(
          'WORKER_FAILED: ' + stderr
        ));
      }

      const match = stdout.match(
        /RESULT=(true|false)/
      );

      if (!match) {
        return reject(new Error(
          'WORKER_RESULT_MISSING'
        ));
      }

      resolve(match[1] === 'true');
    });
  });

  return {
    ready,
    done,
    release() {
      child.stdin.end('GO\n');
    }
  };
}

async function simultaneousConsume(
  t, ledger, keys
) {

  const expiresAt = Date.now() + 120000;

  const workers = keys.map(key =>
    worker(t, ledger, key, expiresAt)
  );

  const completion = Promise.all(
    workers.map(item => item.done)
  );

  // Register rejection handling before readiness.
  completion.catch(() => {});

  await Promise.all(
    workers.map(item => item.ready)
  );

  for (const item of workers) {
    item.release();
  }

  const outcomes = await completion;

  return { outcomes, expiresAt };
}

test('eight concurrent processes admit shared nonce exactly once',
async t => {

  const ledger = ledgerFixture(t);
  const key = 'shared-' + randomUUID();

  const { outcomes, expiresAt } =
    await simultaneousConsume(
      t,
      ledger,
      Array(8).fill(key)
    );

  assert.equal(outcomes.length, 8);

  assert.equal(
    outcomes.filter(Boolean).length,
    1
  );

  assert.equal(
    outcomes.filter(value => !value).length,
    7
  );

  const guard = new ConsentReplayGuard({
    stateFilePath: ledger
  });

  assert.equal(
    guard.consume(key, expiresAt),
    false
  );

  const records = readFileSync(
    ledger, 'utf8'
  ).trim().split('\n').map(JSON.parse);

  assert.equal(
    records.filter(record =>
      record.nonce === key
    ).length,
    1
  );
});


test('concurrent distinct identifiers retain all admitted records',
async t => {

  const ledger = ledgerFixture(t);

  const keys = Array.from(
    { length: 8 },
    () => 'distinct-' + randomUUID()
  );

  const { outcomes, expiresAt } =
    await simultaneousConsume(
      t, ledger, keys
    );

  assert.equal(
    outcomes.filter(Boolean).length,
    8
  );

  const guard = new ConsentReplayGuard({
    stateFilePath: ledger
  });

  for (const key of keys) {
    assert.equal(
      guard.consume(key, expiresAt),
      false
    );
  }

  const records = readFileSync(
    ledger, 'utf8'
  ).trim().split('\n').map(JSON.parse);

  assert.equal(records.length, 8);

  assert.deepEqual(
    new Set(records.map(record =>
      record.nonce
    )),
    new Set(keys)
  );
});