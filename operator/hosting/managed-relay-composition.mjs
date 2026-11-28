/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.MANAGED.COMPOSITION
TAG: LEEWAY.RUNTIME.OWNED.TRANSPORT
WHAT: Compose existing gateway and trusted relay admission.
WHY: Preserve a single managed transport listener.
WHO: LeeWay Industries.
AUTHORITY: Transport only.
*/

import {
  createPublicMcpHttpServer
} from './start-public-mcp-ingress.mjs';

import {
  createTrustedRelayAdmission
} from './trusted-relay-admission.mjs';

import {
  createDeviceRelayServer
} from '../../api/device-relay.mjs';

export function createManagedRelayComposition({
  deviceRegistry,
  verifyTransportCredential,
  authorizeCommand = null,
  replayGuard = null,
  env = process.env,
  fetchImpl = globalThis.fetch
} = {}) {

  const verifyEnrollment = createTrustedRelayAdmission({
    deviceRegistry,
    verifyTransportCredential
  });

  let relay;

  const server = createPublicMcpHttpServer({
    env,
    fetchImpl,
    attachQualifiedRelay(httpServer) {
      relay = createDeviceRelayServer({
        httpServer,
        replayGuard,
        authorizeCommand,
        verifyEnrollment
      });
    }
  });

  if (!relay || relay.server !== server) {
    throw new Error('MANAGED_RELAY_COMPOSITION_FAILED');
  }

  return Object.freeze({
    server,
    relay,
    authority: 'TRANSPORT_ONLY'
  });
}