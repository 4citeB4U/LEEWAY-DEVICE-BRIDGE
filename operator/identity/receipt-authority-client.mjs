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

const IDENT = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

export function receiptPayloadSha256(evidence) {
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) throw new Error('RECEIPT_EVIDENCE_INVALID');
  return createHash('sha256').update(canonical(evidence), 'utf8').digest('hex');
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

  return async function receiptAuthoritySink(evidence) {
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
    if (!Number.isInteger(admitted?.receipt_id) || admitted.payload_sha256 !== payloadSha256 || admitted.durable_readback !== true) {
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