import test from 'node:test';
import assert from 'node:assert/strict';
import { admitScopedCommand } from '../operator/scoped-admission.mjs';

function fixture() {
  const request = { leaseId:'l1', operatorId:'o1', customerId:'c1', targetId:'d1',
    platform:'test', capability:'state.read', authorityTier:'READ' };
  const lease = { ...request, issuedAtMs:100, heartbeatAtMs:120, expiresAtMs:500,
    revoked:false, capabilities:['state.read'], authorityTiers:['READ'] };
  const host = { now:()=>150, maxSilenceMs:50, requiredTier:async()=> 'READ',
    resolvePrincipal:async()=>({operatorId:'o1',customerId:'c1'}),
    resolveLease:async()=>lease,
    registry:{operatorId:'leeway.device.operator',adapters:[{platform:'test',adapterId:'test',
      capabilities:{'state.read':{state:'SUPPORTED'}}}]} };
  return {request,lease,host};
}
test('routes only a scoped request', async()=>{
  const {request,host}=fixture();
  assert.equal((await admitScopedCommand(request,host)).state,'AUTHORIZED_TO_ROUTE');
});
for (const [name,change,reason] of [
  ['tenant', f=>f.lease.customerId='other','LEASE_SCOPE_MISMATCH'],
  ['target', f=>f.lease.targetId='other','LEASE_SCOPE_MISMATCH'],
  ['principal', f=>f.request.operatorId='other','PRINCIPAL_MISMATCH'],
  ['expiry', f=>f.lease.expiresAtMs=150,'LEASE_EXPIRED'],
  ['revocation', f=>f.lease.revoked=true,'LEASE_REVOKED_OR_INVALID'],
  ['heartbeat', f=>{f.lease.heartbeatAtMs=100; f.host.now=()=>151},'HEARTBEAT_STALE'],
  ['future heartbeat', f=>f.lease.heartbeatAtMs=151,'INVALID_LEASE_TIME'],
  ['capability', f=>f.lease.capabilities=[],'CAPABILITY_NOT_LEASED'],
  ['tier', f=>f.request.authorityTier='ADMIN','CAPABILITY_NOT_LEASED'],
  ['invalid tier', f=>f.request.authorityTier='BYPASS','INVALID_REQUEST']
]) test(name,async()=>{
  const f=fixture(); change(f);
  assert.equal((await admitScopedCommand(f.request,f.host)).reason,reason);
});
test('request cannot supply human confirmation',async()=>{
  const {request,lease,host}=fixture();
  request.authorityTier='MUTATE'; request.humanConfirmed=true;
  lease.authorityTiers.push('MUTATE'); host.requiredTier=async()=> 'MUTATE';
  assert.equal((await admitScopedCommand(request,host)).reason,'HUMAN_CONFIRMATION_REQUIRED');
});
test('dependency failure closes admission',async()=>{
  const {request,host}=fixture();
  host.resolveLease=async()=>{throw Error('offline')};
  assert.equal((await admitScopedCommand(request,host)).reason,'ADMISSION_DEPENDENCY_FAILED');
});
