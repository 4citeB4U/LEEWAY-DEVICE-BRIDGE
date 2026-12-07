import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
test('unsigned release artifacts detect tampering', () => {
  const summaryPath = path.join(root, 'dist', 'extension-v2-SHA256SUMS.json');
  assert.ok(existsSync(summaryPath), 'CI/local packaging must run before integrity verification');
  const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));
  for (const [name, record] of Object.entries(summary)) {
    const bytes = readFileSync(path.join(root, 'dist', name));
    const digest = createHash('sha256').update(bytes).digest('hex');
    assert.equal(digest, record.sha256);
    const tampered = Buffer.from(bytes); tampered[0] ^= 0xff;
    assert.notEqual(createHash('sha256').update(tampered).digest('hex'), record.sha256);
  }
});
