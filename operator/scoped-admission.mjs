/**
 * Portable scoped admission for the Device Operator.
 * Lease resolution and identity must come from trusted host composition.
 * Admission is a routing decision only. It never executes device actions.
 */
import { admitCommand } from './device-operator.mjs';

const identifier = value => typeof value === 'string' &&
  value.length > 0 && value.length <= 128 && /^[a-zA-Z0-9_.:-]+$/.test(value);
const timestamp = value => Number.isSafeInteger(value) && value >= 0;

export async function admitScopedCommand(request, host) {
  const deny = reason => ({ admitted: false, state: 'BLOCKED', reason });
  if (!request || typeof request !== 'object' ||
      !['leaseId','operatorId','customerId','targetId','capability','platform'].every(k => identifier(request[k])) ||
      !['READ','MUTATE','ADMIN'].includes(request.authorityTier)) return deny('INVALID_REQUEST');
  if (!host || typeof host.resolveLease !== 'function' ||
      typeof host.resolvePrincipal !== 'function' || typeof host.requiredTier !== 'function' || typeof host.now !== 'function')
    return deny('TRUSTED_HOST_REQUIRED');
  try {
    const now = host.now();
    if (!timestamp(now)) return deny('INVALID_CLOCK');
    const principal = await host.resolvePrincipal();
    if (!principal || principal.operatorId !== request.operatorId ||
        principal.customerId !== request.customerId) return deny('PRINCIPAL_MISMATCH');
    const lease = await host.resolveLease(request.leaseId);
    if (!lease || lease.leaseId !== request.leaseId) return deny('UNKNOWN_LEASE');
    if (lease.revoked !== false) return deny('LEASE_REVOKED_OR_INVALID');
    if (![lease.issuedAtMs, lease.expiresAtMs, lease.heartbeatAtMs].every(timestamp) ||
        lease.issuedAtMs > now || lease.heartbeatAtMs < lease.issuedAtMs ||
        lease.heartbeatAtMs > now || lease.expiresAtMs <= lease.issuedAtMs)
      return deny('INVALID_LEASE_TIME');
    if (now >= lease.expiresAtMs) return deny('LEASE_EXPIRED');
    if (!Number.isSafeInteger(host.maxSilenceMs) || host.maxSilenceMs <= 0 ||
        now - lease.heartbeatAtMs > host.maxSilenceMs) return deny('HEARTBEAT_STALE');
    if (lease.operatorId !== request.operatorId || lease.customerId !== request.customerId ||
        lease.targetId !== request.targetId || lease.platform !== request.platform)
      return deny('LEASE_SCOPE_MISMATCH');
    if (!Array.isArray(lease.capabilities) || !lease.capabilities.includes(request.capability) ||
        !Array.isArray(lease.authorityTiers) || !lease.authorityTiers.includes(request.authorityTier))
      return deny('CAPABILITY_NOT_LEASED');
    const required = await host.requiredTier(request.platform, request.capability);
    if (required !== request.authorityTier) return deny('CAPABILITY_TIER_MISMATCH');
    // Confirmation is resolved by the host, never accepted from request JSON.
    const confirmed = typeof host.confirmationFor === 'function' &&
      await host.confirmationFor(request, principal) === true;
    return admitCommand({ platform: request.platform, capability: request.capability,
      authorityTier: request.authorityTier, humanConfirmed: confirmed }, host.registry);
  } catch {
    return deny('ADMISSION_DEPENDENCY_FAILED');
  }
}
