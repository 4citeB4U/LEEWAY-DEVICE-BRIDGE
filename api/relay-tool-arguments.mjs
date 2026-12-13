/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.RELAY.ARGUMENTS
TAG: LEEWAY.RELAY.TOOL.ARGUMENTS.V1
WHAT: Normalize canonical and legacy MCP tool argument shapes at the relay boundary.
WHY: Nested wrappers must not erase process argv or bypass bounded defaults.
AUTHORITY: Transport normalization only; existing owner and Runtime gates remain authoritative.
*/

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function normalizeRelayToolArguments(raw, capability = null) {
  if (!object(raw)) return {};
  const nested = object(raw.arguments) ? raw.arguments : null;
  const normalized = nested
    ? (() => {
        const { arguments: _wrapper, ...outer } = raw;
        return { ...nested, ...outer };
      })()
    : { ...raw };
  if (capability === 'device.process.execute') {
    if (!Object.hasOwn(normalized, 'arguments')) normalized.arguments = [];
    if (!Object.hasOwn(normalized, 'cwd')) normalized.cwd = '.';
    if (!Object.hasOwn(normalized, 'timeoutMs')) normalized.timeoutMs = 30_000;
  }
  return normalized;
}
