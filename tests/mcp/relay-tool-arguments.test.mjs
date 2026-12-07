import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRelayToolArguments } from '../../api/relay-tool-arguments.mjs';

test('legacy nested process request preserves argv and bounded defaults', () => {
  const input = {
    deviceId: 'pc-primary',
    arguments: {
      executable: 'powershell',
      arguments: ['-NoProfile', '-NonInteractive', '-Command', '[System.Environment]::OSVersion.VersionString'],
      timeoutMs: 10_000,
    },
  };
  const output = normalizeRelayToolArguments(input, 'device.process.execute');
  assert.deepEqual(output, {
    deviceId: 'pc-primary', executable: 'powershell',
    arguments: input.arguments.arguments, cwd: '.', timeoutMs: 10_000,
  });
  assert.deepEqual(input.arguments.arguments, ['-NoProfile', '-NonInteractive', '-Command', '[System.Environment]::OSVersion.VersionString']);
});

test('canonical flat process request remains intact and defaults only absent fields', () => {
  assert.deepEqual(normalizeRelayToolArguments({ deviceId: 'pc-primary', executable: 'git', cwd: 'child', arguments: ['--version'], timeoutMs: 5000 }, 'device.process.execute'),
    { deviceId: 'pc-primary', executable: 'git', cwd: 'child', arguments: ['--version'], timeoutMs: 5000 });
  assert.deepEqual(normalizeRelayToolArguments({ deviceId: 'pc-primary', executable: 'git' }, 'device.process.execute'),
    { deviceId: 'pc-primary', executable: 'git', cwd: '.', arguments: [], timeoutMs: 30_000 });
});

test('outer device identity wins and non-process tools receive no process defaults', () => {
  assert.deepEqual(normalizeRelayToolArguments({ deviceId: 'pc-primary', arguments: { deviceId: 'wrong-device', path: 'notes.txt' } }, 'device.files.read'),
    { deviceId: 'pc-primary', path: 'notes.txt' });
  assert.deepEqual(normalizeRelayToolArguments({ deviceId: 'pc-primary', arguments: { path: 'notes.txt' } }, 'device.files.read'),
    { deviceId: 'pc-primary', path: 'notes.txt' });
  assert.deepEqual(normalizeRelayToolArguments({ deviceId: 'pc-primary', executable: 'git', arguments: 'not-an-array' }, 'device.process.execute').arguments,
    'not-an-array');
});
