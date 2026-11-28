/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.RELAY.ADMISSION
TAG: LEEWAY.TRUSTED.RUNTIME.REGISTRY.ADAPTER
WHAT: Compose existing trusted registration and credential verification.
WHY: Prevent relay-created device authority.
WHO: LeeWay Industries.
HOW: Explicit host-injected dependencies.
AUTHORITY: Transport admission only.
*/

const ROLES = new Set([
  'phone',
  'client',
  'workstation'
]);

export function createTrustedRelayAdmission({
  deviceRegistry,
  verifyTransportCredential
} = {}) {

  if (!(deviceRegistry instanceof Map)) {
    throw new Error('TRUSTED_DEVICE_REGISTRY_REQUIRED');
  }

  if (typeof verifyTransportCredential !== 'function') {
    throw new Error('TRANSPORT_CREDENTIAL_VERIFIER_REQUIRED');
  }

  return function verifyEnrollment(candidate) {

    if (!candidate || typeof candidate !== 'object') {
      return false;
    }

    const { role, deviceId, token } = candidate;

    if (!ROLES.has(role)) return false;

    if (typeof deviceId !== 'string' ||
        deviceId.length === 0 ||
        deviceId.length > 128) {
      return false;
    }

    if (typeof token !== 'string' ||
        token.length === 0 ||
        token.length > 512) {
      return false;
    }

    const record = deviceRegistry.get(deviceId);

    if (!record || typeof record !== 'object') {
      return false;
    }

    try {
      return verifyTransportCredential(
        Object.freeze({ role, deviceId, token }),
        record
      ) === true;
    } catch {
      return false;
    }
  };
}