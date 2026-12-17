/*
LEX
HEADER — WHO / WHAT / WHEN / WHERE / HOW / WHY
Who: Lex (Codex)
What: Integrate the original Receipt canonical encoder and immutable evidence snapshot
When: 2026-12-16 21:02 CST, 21:00 cycle
Where: Device Bridge #165, operator/identity/receipt-authority-client.mjs
How: Apply Robert's exact encoder and snapshot before any provider await
Why: Bind the same evidence to the signed request and receipt readback
Engineering Loop Maintained: INVESTIGATE → DIAGNOSE → PLAN → IMPLEMENT → TEST → VALIDATE → REPAIR → RETEST → VERIFY → EVIDENCE → CHECKPOINT → CONTINUE
LeeWay Standards Upheld: Original ownership, signed authority boundaries, zero overwrite
*/
/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.RECEIPT.AUTHORITY.CLIENT
TAG: LEEWAY.DB13.STRICT_RECEIPT_CONTRACT.V1
5WH:
WHAT = Authenticated Device Bridge append/readback adapter for the canonical Receipt Authority.
WHY = Forward the original request-bound Veritas attestation, evidence bundle and request ID without issuing authority locally.
WHO = Device Bridge maintainers under Creator authority; Veritas and Receipt Authority retain their authority.
WHERE = operator/identity/receipt-authority-client.mjs in 4citeB4U/LEEWAY-DEVICE-BRIDGE.
WHEN = 2026-12-14 America/Chicago.
HOW = Host-injected signed providers, strict field forwarding, canonical payload hash and durable readback verification.
LICENSE = Existing repository terms; no new license asserted.
AUTHORITY = Client adapter only; never a signer, Veritas issuer, Formula evaluator or Receipt Authority.
*/

import { createHash } from 'node:crypto';
import { types } from 'node:util';

const IDENT = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function scalarString(s) {
  if (!s.isWellFormed()) throw new Error('UNPAIRED_SURROGATE');
  return JSON.stringify(s);
}
function codePointCompare(a,b) {
  const aa=Array.from(a,c=>c.codePointAt(0)),bb=Array.from(b,c=>c.codePointAt(0));
  for(let i=0;i<Math.min(aa.length,bb.length);i++) if(aa[i]!==bb[i]) return aa[i]-bb[i];
  return aa.length-bb.length;
}
function numberForWire(n) {
  if (!Number.isFinite(n)) throw new Error('NONFINITE');
  const s=JSON.stringify(n);
  if (/^-?\d+$/.test(s)) return s;
  const sign=s[0]==='-'?'-':''; const [mant,exp='0']=s.replace(/^-/,'').split('e');
  const decimal=mant.indexOf('.')===-1?mant.length:mant.indexOf('.');
  const digits=mant.replace('.',''); const first=digits.search(/[1-9]/);
  if(first===-1) return sign+'0.0';
  const exponent=Number(exp)+decimal-first-1;
  const coeff=digits.slice(first).replace(/0+$/,'');
  if(exponent < -4 || exponent >= 16) return sign+coeff[0]+(coeff.length>1?'.'+coeff.slice(1):'')+'e'+(exponent<0?'-':'+')+String(Math.abs(exponent)).padStart(2,'0');
  const point=exponent+1;
  if(point<=0) return sign+'0.'+'0'.repeat(-point)+coeff;
  if(point>=coeff.length) return sign+coeff+'0'.repeat(point-coeff.length)+'.0';
  return sign+coeff.slice(0,point)+'.'+coeff.slice(point);
}
function canonical(v) {
  if(v===null) return 'null';
  if(typeof v==='string') return scalarString(v);
  if(typeof v==='boolean') return v?'true':'false';
  if(typeof v==='number') return numberForWire(v);
  if(Array.isArray(v)) return '['+v.map(canonical).join(',')+']';
  if(typeof v==='object') return '{'+Object.keys(v).sort(codePointCompare).map(k=>scalarString(k)+':'+canonical(v[k])).join(',')+'}';
  throw new Error('NON_JSON');
}

function snapshotEvidence(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'object' || types.isProxy(value) || ancestors.has(value)) throw new Error('RECEIPT_EVIDENCE_INVALID');
  const array = Array.isArray(value);
  if (Object.getPrototypeOf(value) !== (array ? Array.prototype : Object.prototype)) throw new Error('RECEIPT_EVIDENCE_INVALID');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (keys.some(k => typeof k !== 'string')) throw new Error('RECEIPT_EVIDENCE_INVALID');
  if (array && (keys.length !== value.length + 1 || !keys.includes('length'))) throw new Error('RECEIPT_EVIDENCE_INVALID');
  const copy = array ? [] : {};
  ancestors.add(value);
  try {
    for (const key of keys) {
      if (array && key === 'length') continue;
      if (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length)) throw new Error('RECEIPT_EVIDENCE_INVALID');
      const d = descriptors[key];
      if (!d.enumerable || !Object.hasOwn(d, 'value')) throw new Error('RECEIPT_EVIDENCE_INVALID');
      Object.defineProperty(copy, key, { value: snapshotEvidence(d.value, ancestors), enumerable: true, writable: false, configurable: false });
    }
    return Object.freeze(copy);
  } finally { ancestors.delete(value); }
}

export function receiptPayloadSha256(evidence) {
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) throw new Error('RECEIPT_EVIDENCE_INVALID');
  // Public hash callers must use the same validated JSON domain as the sink.
  return createHash('sha256').update(canonical(snapshotEvidence(evidence)), 'utf8').digest('hex');
}

function loopbackEndpoint(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('RECEIPT_AUTHORITY_URL_INVALID'); }
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) || url.username || url.password) {
    throw new Error('RECEIPT_AUTHORITY_LOOPBACK_REQUIRED');
  }
  return url.href.replace(/\/$/, '');
}

function provider(name, value) {
  if (typeof value !== 'function') throw new Error(name + '_PROVIDER_REQUIRED');
  return value;
}

async function post(fetchImpl, url, body) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(5000),
    });
  } catch { throw new Error('RECEIPT_AUTHORITY_UNAVAILABLE'); }
  let payload;
  try { payload = await response.json(); } catch { throw new Error('RECEIPT_AUTHORITY_RESPONSE_INVALID'); }
  if (!response.ok) throw new Error('RECEIPT_AUTHORITY_DENIED');
  return payload;
}

export function createReceiptAuthoritySink({
  endpoint,
  tenant,
  producer,
  workId,
  admissionEnvelopeProvider,
  requestIdProvider,
  veritasAttestationProvider,
  evidenceBundleProvider,
  fetchImpl = globalThis.fetch,
} = {}) {
  const base = loopbackEndpoint(endpoint);
  if (![tenant, producer, workId].every(value => typeof value === 'string' && IDENT.test(value))) {
    throw new Error('RECEIPT_AUTHORITY_IDENTITY_INVALID');
  }
  provider('RECEIPT_ADMISSION_ENVELOPE', admissionEnvelopeProvider);
  provider('RECEIPT_REQUEST_ID', requestIdProvider);
  provider('RECEIPT_VERITAS_ATTESTATION', veritasAttestationProvider);
  provider('RECEIPT_EVIDENCE_BUNDLE', evidenceBundleProvider);
  if (typeof fetchImpl !== 'function') throw new Error('RECEIPT_AUTHORITY_FETCH_REQUIRED');

  return async function receiptAuthoritySink(input) {
    const evidence = snapshotEvidence(input);
    const eventId = evidence?.id;
    if (typeof eventId !== 'string' || !IDENT.test(eventId)) throw new Error('RECEIPT_EVENT_ID_INVALID');
    const payloadSha256 = receiptPayloadSha256(evidence);
    const providerContext = { tenant, category: 'device-bridge', producer, eventId, workId, payloadSha256, evidence };
    const requestId = await requestIdProvider({ action: 'ADMIT_RECEIPT', ...providerContext });
    if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) throw new Error('RECEIPT_REQUEST_ID_INVALID');
    const evidenceBundle = await evidenceBundleProvider({ requestId, ...providerContext });
    if (!evidenceBundle || typeof evidenceBundle !== 'object' || Array.isArray(evidenceBundle)) {
      throw new Error('RECEIPT_EVIDENCE_BUNDLE_INVALID');
    }
    const veritasAttestation = await veritasAttestationProvider({
      requestId, evidenceBundle, ...providerContext,
    });
    if (!veritasAttestation || typeof veritasAttestation !== 'object' || Array.isArray(veritasAttestation)) {
      throw new Error('RECEIPT_VERITAS_ATTESTATION_INVALID');
    }
    const admission = await admissionEnvelopeProvider({
      action: 'ADMIT_RECEIPT', requestId, evidenceBundle, veritasAttestation, ...providerContext,
    });
    const admitted = await post(fetchImpl, base + '/v1/receipts', {
      verification: admission,
      tenant,
      category: 'device-bridge',
      producer,
      event_id: eventId,
      work_id: workId,
      evidence,
      veritas_attestation: veritasAttestation,
      evidence_bundle: evidenceBundle,
      request_id: requestId,
    });
    if (!Number.isSafeInteger(admitted?.receipt_id) || admitted.receipt_id <= 0 || admitted.payload_sha256 !== payloadSha256 || admitted.durable_readback !== true) {
      throw new Error('RECEIPT_AUTHORITY_ADMISSION_INVALID');
    }
    const readbackEnvelope = await admissionEnvelopeProvider({
      action: 'READ_RECEIPT', requestId, tenant, receiptId: admitted.receipt_id, payloadSha256, evidence,
    });
    const readback = await post(fetchImpl, base + '/v1/receipts/read', {
      verification: readbackEnvelope,
      tenant,
      receipt_id: admitted.receipt_id,
    });
    if (readback?.receipt_id !== admitted.receipt_id || readback.payload_sha256 !== payloadSha256 || readback.durable_readback !== true) {
      throw new Error('RECEIPT_AUTHORITY_READBACK_INVALID');
    }
    return {
      receiptId: admitted.receipt_id,
      payloadSha256,
      durableReadback: true,
      replayed: admitted.replayed === true,
    };
  };
}