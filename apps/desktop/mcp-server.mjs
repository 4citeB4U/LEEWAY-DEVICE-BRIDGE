/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.MCP_SERVER
TAG: SERVER.DEVICE_BRIDGE.MCP.MANDATORY_SKILL_BOOTSTRAP.V1
5WH:
WHAT = Expose Device Bridge MCP tools with mandatory LeeWay skill inheritance before other tool calls.
WHY = Prevent connected clients from bypassing LeeWay Standards, engineering, 5WH header and dialect requirements.
WHO = LeeWay Device Bridge maintainers; authenticated Runtime and authorized contributors.
WHERE = apps/desktop/mcp-server.mjs
WHEN = 2026-12-18
HOW = Deliver MCP operating instructions, hash-read the nine mandatory skills from a configured reference-only catalog, and fail closed until complete.
AUTHORITY: LeeWay Standards; device execution remains subject to Runtime/C3 admission.
LICENSE: MIT
*/
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { planWorkflow } from '../../operator/state-workflow.mjs';
import { Bridge, schemas } from '../../packages/protocol/index.mjs';
import {
  LEEWAY_MCP_INSTRUCTIONS,
  LEEWAY_OPERATING_CONTRACT,
  LEEWAY_OPERATING_CONTRACT_ID,
  LEEWAY_OPERATING_CONTRACT_VERSION,
} from '../../packages/protocol/operating-contract.mjs';
import { RelayAdapter } from '../../packages/agent-relay/index.mjs';
import { DesktopAdapter } from './adapter.mjs';
import { PhysicalAndroidAdapter, PhysicalAppleAdapter } from '../../operator/physical-adapters.mjs';
import { createC3AdmissionBinding } from '../../operator/c3-admission-binding.mjs';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

import {
  requireHostInjectedC3Composition,
  requireTrustedRuntimeComposition,
} from './runtime-composition.mjs';

function screenResult(value) {
  if (value.ok !== true) return null;
  const capture = value.result;
  const fail = () => ({ isError: true, content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'INVALID_SCREEN_IMAGE', receipt: value.receipt }) }] });
  if (!capture || capture.ok !== true || !['image/jpeg', 'image/png'].includes(capture.mimeType)
    || typeof capture.base64 !== 'string' || capture.base64.length === 0 || capture.base64.length > 8 * 1024 * 1024
    || capture.base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(capture.base64)
    || !Number.isInteger(capture.width) || capture.width < 1 || capture.width > 32768
    || !Number.isInteger(capture.height) || capture.height < 1 || capture.height > 32768) return fail();
  const bytes = Buffer.from(capture.base64, 'base64');
  if (bytes.toString('base64') !== capture.base64) return fail();
  const magicMatches = capture.mimeType === 'image/jpeg'
    ? bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9
    : bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!magicMatches) return fail();
  // The existing receipt binds the complete adapter result including image bytes.
  // Only safe image metadata enters text; the native image is sent exactly once.
  return { content: [
    { type: 'text', text: JSON.stringify({ ok: true, result: { ok: true, mimeType: capture.mimeType, width: capture.width, height: capture.height }, receipt: value.receipt }) },
    { type: 'image', mimeType: capture.mimeType, data: capture.base64 },
  ] };
}

function visionFrameResult(value) {
  if (value.ok !== true) return null;
  const frame = value.result?.frame;
  if (!frame || frame.image === undefined || frame.image === null) return null;
  const capture = frame.image;
  const fail = () => ({ isError: true, content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'INVALID_VISION_IMAGE', receipt: value.receipt }) }] });
  if (!capture || typeof capture !== 'object' || !['image/jpeg', 'image/png'].includes(capture.mimeType)
    || typeof capture.base64 !== 'string' || capture.base64.length === 0 || capture.base64.length > 8 * 1024 * 1024
    || capture.base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(capture.base64)
    || !Number.isInteger(capture.width) || capture.width < 1 || capture.width > 32768
    || !Number.isInteger(capture.height) || capture.height < 1 || capture.height > 32768
    || typeof capture.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(capture.sha256)) return fail();
  const bytes = Buffer.from(capture.base64, 'base64');
  if (bytes.length === 0 || bytes.length > 8 * 1024 * 1024 || bytes.toString('base64') !== capture.base64) return fail();
  const magicMatches = capture.mimeType === 'image/jpeg'
    ? bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9
    : bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!magicMatches || createHash('sha256').update(bytes).digest('hex') !== capture.sha256) return fail();
  const safeFrame = { ...frame, image: {
    mimeType: capture.mimeType, width: capture.width, height: capture.height, sha256: capture.sha256,
  } };
  return { content: [
    { type: 'text', text: JSON.stringify({ ok: true, result: { ...value.result, frame: safeFrame }, receipt: value.receipt }) },
    { type: 'image', mimeType: capture.mimeType, data: capture.base64 },
  ] };
}

function trustedRegistryEntries(deviceRegistry) {
  if (deviceRegistry instanceof Map) return [...deviceRegistry.entries()];
  if (Array.isArray(deviceRegistry)) return deviceRegistry.map(record => [record?.id ?? record?.deviceId, record]);
  return [];
}

function trustedRegistryRecord(deviceRegistry, deviceId) {
  return trustedRegistryEntries(deviceRegistry).find(([id]) => id === deviceId)?.[1] ?? null;
}

function hasSourceBoundWindowsIdentity(deviceId, record) {
  if (record?.platform !== 'windows') return true;
  return typeof deviceId === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(deviceId) &&
    (record.id === undefined || record.id === deviceId) &&
    (record.deviceId === undefined || record.deviceId === deviceId) &&
    record.identityVerified === true &&
    record.registrationState === 'TRUSTED_REGISTRY_READ' &&
    record.identitySource === 'WINDOWS_CIM_READONLY' &&
    record.passportAuthority === 'OWNER_SIGNED_WINDOWS_PASSPORT' &&
    typeof record.ownerSubject === 'string' && record.ownerSubject.length > 0 &&
    typeof record.passportSha256 === 'string' && /^[a-f0-9]{64}$/i.test(record.passportSha256);
}

function hasTrustedDeviceRegistration(deviceRegistry, bridge, deviceId) {
  const record = trustedRegistryRecord(deviceRegistry, deviceId);
  return bridge.devices.has(deviceId) && typeof record?.platform === 'string' &&
    record.platform.trim().length > 0 && hasSourceBoundWindowsIdentity(deviceId, record);
}

export function createServer(bridge, { discoveryOnly = false, readOnlyCapabilities = [], complianceCardProvider = null, visionClientId = null, deviceRegistry = bridge.deviceRegistry ?? null, requireMandatorySkillBootstrap = false, bootstrapState = null, skillSourceProvider = null } = {}) {
  const boundVisionClientId = typeof visionClientId === 'string' && visionClientId.trim() && visionClientId.length <= 128 ? visionClientId : null;
  const server = new McpServer({ name: 'leeway-device-bridge', version: '0.1.0' }, {
    instructions: LEEWAY_MCP_INSTRUCTIONS,
  });
  const result = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }], ...(value.ok === false ? { isError: true } : {}) });
  const mandatorySkillIds = [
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
  let bootstrapComplete = requireMandatorySkillBootstrap ? bootstrapState?.complete === true : true;
  const loadedMandatorySkills = new Set(Array.isArray(bootstrapState?.loadedSkillIds) ? bootstrapState.loadedSkillIds : []);
  const registerGovernedTool = (name, config, handler) => server.registerTool(name, config, async (args, extra) => {
    if (requireMandatorySkillBootstrap && name !== 'leeway_skill_bootstrap' && !bootstrapComplete) {
      return result({
        ok: false,
        error: loadedMandatorySkills.size ? 'LEEWAY_MANDATORY_SKILLS_NOT_LOADED' : 'LEEWAY_SKILL_BOOTSTRAP_REQUIRED',
        requiredFirstTool: 'leeway_skill_bootstrap',
        requiredSkillIds: mandatorySkillIds,
        loadedSkillIds: [...loadedMandatorySkills],
        missingSkillIds: mandatorySkillIds.filter(id => !loadedMandatorySkills.has(id)),
        operationMayHaveExecuted: false,
      });
    }
    return handler(args, extra);
  });

  server.registerTool('leeway_skill_bootstrap', {
    title: 'Mandatory LeeWay skill bootstrap',
    description: 'First MCP tool call for LeeWay work. Returns the complete hash-verified bundle of all nine mandatory skills, Agent Skills AGENTS.md/MEMORY.md, and Device Bridge AGENTS.md. All other LeeWay tools remain blocked until this succeeds.',
    inputSchema: z.object({}),
  }, async () => {
    if (!requireMandatorySkillBootstrap) {
      return result({
        ok: true,
        state: 'INFORMATIONAL_ONLY',
        policyId: 'LEEWAY.MANDATORY.SKILL.BOOTSTRAP.V1',
        policyVersion: '1.0.0',
        requiredSkillIds: mandatorySkillIds,
        bootstrapDoesNotGrantDeviceAuthority: true,
      });
    }

    // Bootstrap source reads are reference-only; actual device and Runtime operations remain under Bridge.call/C3 admission.
    // The configured policy manifest is the single source of truth for the required core order.
    const skillHost = skillSourceProvider
      ? await skillSourceProvider()
      : [...bridge.devices.values()].find(device =>
          Array.isArray(device.grants) &&
          device.grants.includes('skills.list') &&
          device.grants.includes('skills.read') &&
          device.adapter?.skills &&
          typeof device.adapter.skills.list === 'function' &&
          typeof device.adapter.skills.read === 'function'
        );
    if (!skillHost) {
      return result({
        ok: false,
        state: 'LEEWAY_SKILL_AUTHORITY_BLOCKED',
        error: 'LEEWAY_SKILL_SOURCE_UNAVAILABLE',
        requiredSkillIds: mandatorySkillIds,
        operationMayHaveExecuted: false,
        detail: 'Configure an authorized reference-only Agent Skills source with skills.list and skills.read. No device operation was attempted.',
      });
    }

    let missingSkillId = null;
    let bootstrapStage = 'READ_POLICY_MANIFEST';
    try {
      const policyPath = path.resolve(skillHost.adapter.skills.root, '../config/mandatory-skill-bootstrap.v1.json');
      const policyText = await fs.readFile(policyPath, 'utf8');
      const policy = JSON.parse(policyText);
      if (policy.policy_id !== 'LEEWAY.MANDATORY.SKILL.BOOTSTRAP.V1' ||
          !Array.isArray(policy.mandatory_skill_ids) ||
          JSON.stringify(policy.mandatory_skill_ids) !== JSON.stringify(mandatorySkillIds)) {
        throw new Error('MANDATORY_SKILL_POLICY_MISMATCH');
      }
      const policySha256 = createHash('sha256').update(policyText, 'utf8').digest('hex');
      const loaded = [];
      bootstrapStage = 'READ_MANDATORY_SKILLS';
      for (const skillId of mandatorySkillIds) {
        missingSkillId = skillId;
        const catalog = await skillHost.adapter.skills.list({ query: skillId, offset: 0, limit: 100 });
        const entry = catalog.skills.find(item => item.skillId === skillId);
        if (!entry || typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
          throw new Error('MANDATORY_SKILL_MISSING_OR_UNHASHED');
        }
        bootstrapStage = 'READ_SKILL_SOURCE:' + skillId;
        const source = await skillHost.adapter.skills.read({ skillId, expectedSha256: entry.sha256 });
        if (source.referenceOnly !== true || source.workflowExecuted !== false ||
            source.skillId !== skillId || source.sha256 !== entry.sha256 ||
            typeof source.content !== 'string' || source.content.length === 0) {
          throw new Error('MANDATORY_SKILL_SOURCE_READBACK_INVALID');
        }
        loaded.push({ skillId, sha256: source.sha256, bytes: source.bytes, content: source.content });
      }
      const rootInstructions = [];
      bootstrapStage = 'READ_AGENT_SKILLS_ROOT_INSTRUCTIONS';
      const agentSkillsRoot = path.resolve(skillHost.adapter.skills.root, '..');
      for (const file of ['AGENTS.md', 'MEMORY.md']) {
        const content = await fs.readFile(path.join(agentSkillsRoot, file), 'utf8');
        const bytes = Buffer.byteLength(content, 'utf8');
        if (bytes > 262144) throw new Error('ROOT_INSTRUCTION_FILE_TOO_LARGE');
        rootInstructions.push({
          path: file,
          sha256: createHash('sha256').update(content, 'utf8').digest('hex'),
          bytes,
          content,
        });
      }
      bootstrapStage = 'READ_DEVICE_BRIDGE_ROOT_INSTRUCTIONS';
      const deviceBridgeAgents = await fs.readFile(path.resolve(__dirname, '../..', 'AGENTS.md'), 'utf8');
      const deviceBridgeAgentsBytes = Buffer.byteLength(deviceBridgeAgents, 'utf8');
      if (deviceBridgeAgentsBytes > 262144) throw new Error('ROOT_INSTRUCTION_FILE_TOO_LARGE');
      rootInstructions.push({
        path: 'DEVICE_BRIDGE/AGENTS.md',
        sha256: createHash('sha256').update(deviceBridgeAgents, 'utf8').digest('hex'),
        bytes: deviceBridgeAgentsBytes,
        content: deviceBridgeAgents,
      });
      for (const item of loaded) loadedMandatorySkills.add(item.skillId);
      bootstrapComplete = mandatorySkillIds.every(skillId => loadedMandatorySkills.has(skillId));
      if (bootstrapState && typeof bootstrapState === 'object') {
        bootstrapState.complete = bootstrapComplete;
        bootstrapState.loadedSkillIds = [...loadedMandatorySkills];
        bootstrapState.updatedAt = Date.now();
      }
      return result({
        ok: bootstrapComplete,
        state: bootstrapComplete ? 'BOOTSTRAP_LOADED' : 'LEEWAY_SKILL_AUTHORITY_BLOCKED',
        policyId: 'LEEWAY.MANDATORY.SKILL.BOOTSTRAP.V1',
        policyVersion: policy.schema_version,
        policySha256,
        sourceDeviceId: skillHost.id,
        sourceAuthority: 'CONFIGURED_REFERENCE_ONLY_AGENT_SKILLS_CATALOG',
        sourceReadState: 'READ_BACK_HASH_VERIFIED',
        rootInstructionReadState: 'READ_BACK_HASHED',
        rootInstructions,
        loadedSkillIds: [...loadedMandatorySkills],
        requiredSkillIds: mandatorySkillIds,
        skills: loaded,
        requiredFirstRead: [
          'https://github.com/4citeB4U/LeeWay-Standards/blob/main/Docs/governance/LEEWAY-CANONICAL-ENGINEERING-LAWS.md',
          'https://github.com/4citeB4U/LeeWay-Standards/blob/main/standards/PERMANENT-ENGINEERING-RULES.md',
          'https://github.com/4citeB4U/LeeWay-Engineering/blob/main/contracts/EDUCATIONAL-ADOPTION-CONTRACT.md',
          'https://github.com/4citeB4U/Receipt-Authority/blob/main/README.md',
        ],
        canonicalStandardsReadByThisTool: false,
        bootstrapDoesNotGrantDeviceAuthority: true,
        execution: 'NOT_RUN',
        workflowExecuted: false,
      });
    } catch (error) {
      loadedMandatorySkills.clear();
      bootstrapComplete = false;
      if (bootstrapState && typeof bootstrapState === 'object') {
        bootstrapState.complete = false;
        bootstrapState.loadedSkillIds = [];
        bootstrapState.updatedAt = Date.now();
      }
      return result({
        ok: false,
        state: 'LEEWAY_SKILL_AUTHORITY_BLOCKED',
        error: error instanceof Error && /^[A-Z][A-Z0-9_]{0,127}$/.test(error.message)
          ? error.message : 'MANDATORY_SKILL_BOOTSTRAP_READ_FAILED',
        requiredSkillIds: mandatorySkillIds,
        loadedSkillIds: [],
        missingSkillId,
        failureStage: bootstrapStage,
        operationMayHaveExecuted: false,
      });
    }
  });
  registerGovernedTool('leeway_operating_contract', {
    title: 'LeeWay agent operating contract',
    description: 'Read the versioned LeeWay engineering-loop and evidence contract delivered in MCP initialize instructions. Guidance does not grant capability or replace Runtime admission.',
    inputSchema: {},
  }, async () => result({
    contractId: LEEWAY_OPERATING_CONTRACT_ID,
    version: LEEWAY_OPERATING_CONTRACT_VERSION,
    source: 'LEEWAY_DEVICE_BRIDGE_CANONICAL_PROTOCOL',
    enforcementBoundary: 'CLIENT_GUIDANCE_AND_EXISTING_RUNTIME_ADMISSION',
    contract: LEEWAY_OPERATING_CONTRACT,
  }));
  // Caller-supplied workflow planning is simulation-only and safe in discovery-only sessions.
  registerGovernedTool('device_workflow_plan', {
    description: 'Evaluate a bounded workflow against a caller-supplied snapshot. Returns proposals only. No device observation or execution is verified.',
    inputSchema: {
      deviceId: z.string().min(1).max(128),
      sequence: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
      values: z.record(z.string().max(128), z.union([z.string().max(1024), z.number(), z.boolean()])),
      steps: z.array(z.object({
        id: z.string().min(1).max(128),
        capability: z.string().min(1).max(128),
        when: z.object({ key: z.string().min(1).max(128), equals: z.union([z.string().max(1024), z.number(), z.boolean()]) })
      })).max(100)
    }
  }, async ({deviceId, sequence, values, steps}) => {
    try {
      return result({state:'SIMULATION_ONLY', observationAuthority:'CALLER_SUPPLIED',
        proposals:planWorkflow(steps, {deviceId, sequence, values}), execution:'NOT_RUN'});
    } catch (error) {
      return result({ok:false, error:error.message});
    }
  });
  registerGovernedTool('bridge_devices', { description: 'List configured adapters only when their device ID also exists in the trusted Runtime device registry. Configuration alone is not registration, and registration does not prove live reachability.', inputSchema: {} }, async () => {
    const registryBound = deviceRegistry instanceof Map || Array.isArray(deviceRegistry);
    const devices = trustedRegistryEntries(deviceRegistry)
      .filter(([id]) => hasTrustedDeviceRegistration(deviceRegistry, bridge, id))
      .map(([id]) => id);
    return result({
      devices,
      registrationState: !registryBound ? 'REGISTRATION_AUTHORITY_UNBOUND' : (devices.length ? 'TRUSTED_REGISTRY_READ' : 'NO_REGISTERED_ADAPTERS'),
      registrationAuthority: registryBound ? 'TRUSTED_RUNTIME_DEVICE_REGISTRY' : null,
      reachability: 'NOT_PROBED',
    });
  });
  registerGovernedTool('bridge_capabilities', { description: 'Discover current capabilities for one device; grants and verification are distinct.', inputSchema: { deviceId: z.string().min(1).max(128) } }, async ({ deviceId }) => {
    try {
      const discovery = await bridge.discover(deviceId);
      const record = trustedRegistryRecord(deviceRegistry, deviceId);
      const identityVerified = hasTrustedDeviceRegistration(deviceRegistry, bridge, deviceId);
      return result({
        ...discovery,
        registrationState: identityVerified ? 'REGISTERED_IN_TRUSTED_RUNTIME' : 'NOT_IN_TRUSTED_RUNTIME_REGISTRY',
        identityVerified,
        identitySource: identityVerified ? record.identitySource : null,
        executionAdmission: identityVerified ? 'NOT_CONFERRED_BY_DISCOVERY' : 'IDENTITY_UNVERIFIED',
      });
    } catch { return result({ ok: false, error: 'DISCOVERY_FAILED' }); }
  });
  // Never advertise agent-facing optical operations without an identity supplied by trusted Runtime or authenticated MCP ingress.
  const selectedCapabilities = discoveryOnly ? [...new Set([...readOnlyCapabilities, ...(requireMandatorySkillBootstrap ? ['skills.list', 'skills.read'] : [])])] :
    Object.keys(schemas).filter(name => !name.startsWith('vision.') || boundVisionClientId !== null);
  for (const capability of selectedCapabilities) {
    const schema = schemas[capability];
    if (!schema || (discoveryOnly && !['device.health', 'device.info', 'device.directories.list', 'device.files.read', 'model.hub.catalog', ...(requireMandatorySkillBootstrap ? ['skills.list', 'skills.read'] : [])].includes(capability)))
      throw new Error('DISCOVERY_READ_ONLY_CAPABILITY_DENIED');
    registerGovernedTool(capability.replaceAll('.', '_'), {
      description: `Invoke ${capability} on an explicitly granted device. Availability is checked for each call; unsupported platforms fail closed.`,
      inputSchema: {
        deviceId: z.string().min(1).max(128),
        ...(bridge.requiresComplianceCard && typeof complianceCardProvider !== 'function'
          ? { complianceCard: z.object({}).passthrough() }
          : {}),
        arguments: schema,
      },
    }, async ({ deviceId, arguments: args, complianceCard }) => {
      if (capability.startsWith('vision.') && args.clientId !== boundVisionClientId) {
        return result({ ok: false, error: 'VISION_PRINCIPAL_MISMATCH', operationMayHaveExecuted: false });
      }
      let effectiveComplianceCard = complianceCard;
      if (!effectiveComplianceCard && typeof complianceCardProvider === 'function') {
        try { effectiveComplianceCard = await complianceCardProvider({ deviceId, capability, args }); }
        catch { return result({ ok: false, error: 'COMPLIANCE_CARD_PROVIDER_FAILED', operationMayHaveExecuted: false }); }
      }
      const value = await bridge.call(deviceId, capability, args, { complianceCard: effectiveComplianceCard });
      if (requireMandatorySkillBootstrap && capability === 'skills.read' && value.ok === true &&
          value.result?.referenceOnly === true && value.result?.workflowExecuted === false &&
          mandatorySkillIds.includes(args.skillId)) {
        loadedMandatorySkills.add(args.skillId);
        if (mandatorySkillIds.every(skillId => loadedMandatorySkills.has(skillId))) bootstrapComplete = true;
      }
      if (capability === 'device.screen.capture') return screenResult(value) || result(value);
      if (capability === 'vision.frames.observe') return visionFrameResult(value) || result(value);
      return result(value);
    });
  }
  return server;
}

const deviceSchema = z.object({
  id: z.string().min(1).max(128), type: z.enum(['desktop', 'relay', 'physical-android', 'physical-apple']),
  grants: z.array(z.enum(Object.keys(schemas))).max(Object.keys(schemas).length),
  // Platform names are resolved against the owner-controlled adapter registry.
  // Do not bake a finite OS list or an implicit desktop default into this contract.
  platform: z.string().min(1).max(64).optional(),
  workspace: z.string().optional(), skillsRoot: z.string().max(2048).optional(), voiceEndpoint: z.string().url().optional(), tokenEnv: z.string().regex(/^[A-Z][A-Z0-9_]*$/).optional(),
  url: z.string().url().optional(),
  // Apple camera transport is an explicit local-network pairing, never a
  // default endpoint or a credential embedded in the device entry.
  cameraEndpoint: z.string().regex(/^tcp:\/\/[^\s/:]+(?::\d{1,5})$/).optional(),
  cameraTokenEnv: z.string().regex(/^[A-Z][A-Z0-9_]*$/).optional(),
  // Explicit owner-enrolled USB identity; never rely on a built-in device serial default.
  serial: z.string().regex(/^[A-Za-z0-9._:-]{4,128}$/).optional(),
  hardwareId: z.string().regex(/^[0-9a-fA-F]{16,64}$/).optional(),
}).strict().superRefine((device, context) => {
  const invalid = (message) => context.addIssue({ code: 'custom', message });
  if (device.type === 'physical-android') {
    if (device.platform !== 'android' || !device.serial || device.hardwareId || device.url || device.workspace || device.tokenEnv) invalid('ANDROID_USB_EXPLICIT_IDENTITY_REQUIRED');
  } else if (device.type === 'physical-apple') {
    if (device.platform !== 'ios' || !device.hardwareId || device.serial || device.url || device.workspace || device.tokenEnv) invalid('APPLE_USB_EXPLICIT_IDENTITY_REQUIRED');
    if ((device.cameraEndpoint && !device.cameraTokenEnv) || (!device.cameraEndpoint && device.cameraTokenEnv)) invalid('APPLE_CAMERA_PAIRING_REQUIRED');
  } else if (device.type === 'relay') {
    if (!device.url || !device.tokenEnv || device.workspace || device.serial || device.hardwareId) invalid('REMOTE_RELAY_BINDING_REQUIRED');
  } else if (device.type === 'desktop') {
    if (!device.workspace || device.url || device.tokenEnv || device.serial || device.hardwareId) invalid('LOCAL_DESKTOP_WORKSPACE_REQUIRED');
  } else if (device.serial || device.hardwareId) {
    invalid('PHYSICAL_USB_FIELDS_NOT_ALLOWED');
  }
});

// Configuration grants never act as Formula/Veritas approval. Trusted Runtime
// startup may supply the owner callbacks; otherwise the canonical C3 binding
// receives no Formula/Veritas gates and denies every command.
export function createProductionAdmission(devices, providers = {}) {
  const deviceRegistry = providers.deviceRegistry ?? new Map();
  return createC3AdmissionBinding({
    deviceRegistry,
    registry: providers.adapterRegistry,
    trustedIssuerRegistry: providers.trustedIssuerRegistry,
    replayGuard: providers.replayGuard,
    veritasPreGate: providers.veritasPreGate ?? null,
    consentProvider: providers.consentProvider ?? null,
    formulaPreGate: providers.formulaPreGate ?? null,
  });
}

export async function createConfiguredBridge(configPath, runtimeInput = null) {
  if (!configPath) throw new Error('CONFIG_REQUIRED');
  const runtimeComposition = runtimeInput === null ? null : requireTrustedRuntimeComposition(runtimeInput);
  const config = z.object({ devices: z.array(deviceSchema).min(0).max(32), receipts: z.string().min(1).optional() }).strict().parse(JSON.parse(await fs.readFile(configPath, 'utf8')));
  const base = path.dirname(path.resolve(configPath));
  const receiptPath = config.receipts ? path.resolve(base, config.receipts) : null;
  if (!runtimeComposition && !receiptPath) throw new Error('RECEIPTS_REQUIRED');
  const visionProviders = runtimeComposition?.visionProviders ?? new Map();
  for (const deviceId of visionProviders.keys()) {
    if (!config.devices.some(device => device.id === deviceId && device.type === 'desktop')) {
      throw new Error('TRUSTED_VISION_PROVIDER_DEVICE_NOT_CONFIGURED');
    }
  }
  const devices = config.devices.map(d => {
    let adapter;
    if (d.type === 'desktop') {
      adapter = new DesktopAdapter(d.workspace ? path.resolve(base, d.workspace) : (() => { throw new Error('WORKSPACE_REQUIRED'); })(), {
        skillsRoot: d.skillsRoot ? path.resolve(base, d.skillsRoot) : null,
        voiceEndpoint: d.voiceEndpoint || null, receiptPath, visionProvider: visionProviders.get(d.id) ?? null
      });
    } else if (d.type === 'physical-android') {
      adapter = new PhysicalAndroidAdapter({ serial: d.serial });
    } else if (d.type === 'physical-apple') {
      adapter = new PhysicalAppleAdapter({
        deviceId: d.hardwareId,
        cameraEndpoint: d.cameraEndpoint || null,
        cameraToken: d.cameraTokenEnv ? process.env[d.cameraTokenEnv] : null,
      });
    } else {
      adapter = new RelayAdapter({ deviceId: d.id, url: d.url, token: d.tokenEnv ? process.env[d.tokenEnv] : undefined });
    }
    return { ...d, adapter };
  });
  if (receiptPath) await fs.mkdir(path.dirname(receiptPath), { recursive: true });
  const admission = runtimeComposition?.mode === 'direct'
    ? runtimeComposition.admission
    : createProductionAdmission(devices, runtimeComposition ?? {});
  const bridge = new Bridge(devices, {
    // Without an injected Runtime composition, C3 deliberately denies all execution.
    admission,
    complianceCardGate: runtimeComposition?.complianceCardGate ?? null,
    deviceRegistry: runtimeComposition?.deviceRegistry ?? null,
    receiptSink: runtimeComposition?.receiptSink ?? (evidence => fs.appendFile(receiptPath, JSON.stringify(evidence) + '\n', { mode: 0o600 })),
  });
  return bridge;
}

/**
 * Candidate-only Runtime-to-Device-Bridge seam.
 *
 * The config file contributes adapter construction metadata only. All
 * execution authority is supplied by a trusted host composition and is
 * validated before the existing bridge factory is called. This helper is not
 * a production promotion mechanism and intentionally has no request-facing
 * inputs for authority providers.
 */
export async function createHostInjectedConfiguredBridge(configPath, runtimeInput) {
  const trusted = requireHostInjectedC3Composition(runtimeInput);
  return createConfiguredBridge(configPath, trusted);
}

export async function start(configPath, runtimeInput = null) {
  const bridge = await createConfiguredBridge(configPath, runtimeInput);
  const runtimeComposition = runtimeInput === null ? null : requireTrustedRuntimeComposition(runtimeInput);
  const server = createServer(bridge, {
    complianceCardProvider: runtimeComposition?.complianceCardProvider ?? null,
    visionClientId: runtimeComposition?.visionClientId ?? null,
    deviceRegistry: runtimeComposition?.deviceRegistry ?? null,
    requireMandatorySkillBootstrap: true,
  });
  await server.connect(new StdioServerTransport());
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  start(process.argv[2]).catch(() => { console.error('Device Bridge MCP startup failed; check configuration and credential environment.'); process.exitCode = 1; });
}


