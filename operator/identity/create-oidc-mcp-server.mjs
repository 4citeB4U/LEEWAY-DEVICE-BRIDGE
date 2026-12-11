/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.IDENTITY.BINDING
TAG: LEEWAY.MCP.OIDC.BINDING.V1
WHO: LeeWay Industries
WHAT: Bind the existing canonical read-only MCP host to OIDC API JWT auth
WHY: Prevent HTTP exposure from bypassing OAuth resource validation
WHERE: operator/identity/create-oidc-mcp-server.mjs
WHEN: 2026-10-26
HOW: Fixed owner subject + issuer + exact resource -> authenticated transport
AUTHORITY: Read-only discovery; no device execution enrollment
LICENSE: MIT
*/
import { createRemoteMcpHttpServer } from '../../apps/desktop/remote-mcp-http.mjs';
import { createOidcAuthenticator } from './oidc-access.mjs';

export function createOidcMcpServer({ bridge, issuer, resource, ownerSubject, permission = 'device.bridge.read', tokenAudiences = [], fetchImpl, executionEnabled = true } = {}) {
  const authenticate = createOidcAuthenticator({ issuer, resource, ownerSubject, permission, tokenAudiences, fetchImpl });
  return createRemoteMcpHttpServer({ bridge, authenticate, resourceUrl: resource, authorizationServerUrl: issuer, executionEnabled });
}
