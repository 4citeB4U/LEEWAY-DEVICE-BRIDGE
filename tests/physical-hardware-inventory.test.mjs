/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.PHYSICAL.HARDWARE.INVENTORY.TEST
TAG: LEEWAY.PHYSICAL_HARDWARE_INVENTORY_READONLY_V1
WHAT: Qualify the original platform adapters' read-only hardware inventory branch.
WHY: Ensure evidence stays OS-observed and unavailable fields remain explicit.
AUTHORITY: TEST_ONLY; no production authority, receipt, or physical mutation.
*/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateKeyPairSync, sign } from 'node:crypto';
import { PhysicalAndroidAdapter, PhysicalLinuxAdapter } from '../operator/physical-adapters.mjs';
import { WindowsPcPrimaryAdapter, canonicalWindowsPassportPayload, readWindowsHardwareInventory } from '../operator/windows-pc-primary.mjs';

test('Android inventory returns getprop identity with explicit truth boundary', async () => {
  const commandRunner = async (_exe, args) => {
    assert.equal(args[0], '-s');
    if (args.at(-1) === 'getprop') return { stdout: [
      '[ro.product.manufacturer]: [Samsung]',
      '[ro.product.model]: [SM-F956B]',
      '[ro.product.device]: [f2q]',
      '[ro.product.name]: [f2qxxx]',
      '[ro.product.board]: [kalama]',
      '[ro.hardware]: [qcom]',
      '[ro.soc.model]: [Snapdragon]',
      '[ro.build.version.release]: [15]',
      '[ro.build.version.sdk]: [35]',
    ].join('\n') };
    throw new Error('UNEXPECTED_FIXTURE_COMMAND');
  };
  const result = await new PhysicalAndroidAdapter({ serial: 'TESTADB1234', commandRunner }).execute('device.hardware.inventory');
  assert.equal(result.identity.manufacturer, 'Samsung');
  assert.equal(result.identity.model, 'SM-F956B');
  assert.equal(result.identity.soc, 'Snapdragon');
  assert.equal(result.evidence.classification, 'OS_REPORTED_METADATA');
  assert.ok(result.unavailable.includes('connectorPinout'));
});

test('Linux inventory reads owner-bound sysfs/proc evidence and rejects a mismatched machine id', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'leeway-linux-inventory-'));
  try {
    const sys = path.join(root, 'sys');
    const proc = path.join(root, 'proc');
    const etc = path.join(root, 'etc');
    await fs.mkdir(path.join(sys, 'class', 'dmi', 'id'), { recursive: true });
    await fs.mkdir(path.join(sys, 'class', 'drm'), { recursive: true });
    await fs.mkdir(path.join(sys, 'class', 'net'), { recursive: true });
    await fs.mkdir(proc, { recursive: true });
    await fs.mkdir(etc, { recursive: true });
    await fs.writeFile(path.join(etc, 'machine-id'), 'linux-test-machine-1234');
    await fs.writeFile(path.join(sys, 'class', 'dmi', 'id', 'sys_vendor'), 'Lenovo');
    await fs.writeFile(path.join(sys, 'class', 'dmi', 'id', 'product_name'), 'ThinkPad Fixture');
    await fs.writeFile(path.join(sys, 'class', 'dmi', 'id', 'board_name'), 'Board Fixture');
    await fs.writeFile(path.join(sys, 'class', 'dmi', 'id', 'board_version'), '1.0');
    await fs.writeFile(path.join(sys, 'class', 'dmi', 'id', 'bios_version'), '1.2.3');
    await fs.writeFile(path.join(proc, 'cpuinfo'), 'model name\t: Fixture CPU\nmodel name\t: Fixture CPU\n');
    await fs.mkdir(path.join(sys, 'class', 'drm', 'card0')); await fs.mkdir(path.join(sys, 'class', 'net', 'eth0'));
    const adapter = new PhysicalLinuxAdapter({ machineId: 'linux-test-machine-1234', sysRoot: sys, procRoot: proc, etcRoot: etc });
    const result = await adapter.execute('device.hardware.inventory');
    assert.equal(result.identity.manufacturer, 'Lenovo');
    assert.deepEqual(result.components[0].models, ['Fixture CPU']);
    assert.deepEqual(result.components[1].devices, ['card0']);
    assert.equal(result.evidence.source, 'LINUX_SYSFS_PROC');
    await assert.rejects(() => new PhysicalLinuxAdapter({ machineId: 'different-machine', sysRoot: sys, procRoot: proc, etcRoot: etc }).execute('device.info'), /LINUX_MACHINE_ID_MISMATCH/);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('Windows inventory probe preserves CIM observation classification', async () => {
  let command;
  const payload = { processor: { Name: 'Fixture CPU' }, memory: { Capacity: 16 }, graphics: { Name: 'Fixture GPU' }, storage: [], motherboard: { Manufacturer: 'Fixture Board' }, network: [], usb: [] };
  const result = await readWindowsHardwareInventory({
    hostPlatform: 'win32',
    commandRunner: async (...args) => { command = args; return { stdout: JSON.stringify(payload) }; },
  });
  assert.equal(result.classification, 'OS_REPORTED_METADATA');
  assert.equal(result.graphics[0].Name, 'Fixture GPU');
  assert.match(command[1][3], /Win32_VideoController/);
});

test('Windows adapter keeps inventory behind the existing owner passport verification', async () => {
  const observed = { platform: 'windows', computerUuid: 'uuid-fixture', biosSerialNumber: 'bios-fixture', manufacturer: 'Lenovo', model: '83NX', osVersion: '1', osCaption: 'Windows', osBuild: '1' };
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const body = { schemaVersion: '1.0.0', authority: 'OWNER_SIGNED_WINDOWS_PASSPORT', platform: 'windows', deviceId: 'pc-primary', ownerSubject: 'owner', keyId: 'key', issuedAt: '2026-01-01T00:00:00.000Z', expiresAt: '2027-01-01T00:00:00.000Z', computerUuid: observed.computerUuid, biosSerialNumber: observed.biosSerialNumber, manufacturer: observed.manufacturer, model: observed.model };
  const passport = { ...body, signature: sign(null, Buffer.from(canonicalWindowsPassportPayload(body), 'utf8'), privateKey).toString('base64url') };
  const adapter = new WindowsPcPrimaryAdapter({
    passport, ownerSubject: 'owner', trustRegistry: { key: { status: 'ACTIVE', ownerSubject: 'owner', publicKeySpki: publicKey.export({ type: 'spki', format: 'pem' }) } }, hostPlatform: 'win32',
    probe: async () => observed, inventoryProbe: async () => ({ source: 'WINDOWS_CIM_READONLY', classification: 'OS_REPORTED_METADATA', graphics: [] }),
    clock: () => Date.parse('2026-06-01T00:00:00.000Z'),
  });
  const result = await adapter.execute('device.hardware.inventory');
  assert.equal(result.inventory.classification, 'OS_REPORTED_METADATA');
  assert.deepEqual(result.inventory.graphics, []);
});
