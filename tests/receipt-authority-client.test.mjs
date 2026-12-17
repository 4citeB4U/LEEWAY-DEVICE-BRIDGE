/*
LEEWAY HEADER — DO NOT REMOVE
REGION: LEEWAY.DEVICE.BRIDGE.RECEIPT.AUTHORITY.TEST
TAG: LEEWAY.DB13.STRICT_RECEIPT_CONTRACT.TEST.V1
5WH:
WHAT = Negative and positive contract tests for strict Receipt Authority field forwarding.
WHY = Prevent DB13 from silently dropping request-bound Veritas evidence or request identity.
WHO = Device Bridge maintainers under Creator authority.
WHERE = tests/receipt-authority-client.test.mjs in 4citeB4U/LEEWAY-DEVICE-BRIDGE.
WHEN = 2026-12-14 America/Chicago.
HOW = Mock transport inspection with no signer, credential or production service.
LICENSE = Existing repository terms; no new license asserted.
*/

import test from 'node:test';
import assert from 'node:assert/strict';
import { createReceiptAuthoritySink, receiptPayloadSha256 } from '../operator/identity/receipt-authority-client.mjs';

const requestId = '11111111-1111-4111-8111-111111111111';
const evidence = { id: 'event-1', result: 'ok' };
const bundle = { schema: 'leeway.g3-evidence-bundle.v1', requestId };
const attestation = { schema: 'leeway.veritas.attestation.v1', requestId, verdict: 'PASS' };
const payloadSha256 = receiptPayloadSha256(evidence);

function providers() {
  return {
    requestIdProvider: async () => requestId,
    evidenceBundleProvider: async () => bundle,
    veritasAttestationProvider: async () => attestation,
    admissionEnvelopeProvider: async ({ action }) => ({ decision: { action }, signature: 'test' }),
  };
}

test('requires all host-injected strict authority providers', () => {
  assert.throws(
    () => createReceiptAuthoritySink({
      endpoint: 'http://127.0.0.1:4120',
      tenant: 'tenant-a',
      producer: 'device-bridge',
      workId: 'work-1',
      admissionEnvelopeProvider: providers().admissionEnvelopeProvider,
      fetchImpl: async () => ({ ok: true, json: async () => ({}) }),
    }),
    /RECEIPT_REQUEST_ID_PROVIDER_REQUIRED/,
  );
});

test('forwards request_id, evidence_bundle and veritas_attestation and verifies readback', async () => {
  const calls = [];
  const sink = createReceiptAuthoritySink({
    endpoint: 'http://127.0.0.1:4120',
    tenant: 'tenant-a',
    producer: 'device-bridge',
    workId: 'work-1',
    ...providers(),
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      if (calls.length === 1) {
        return { ok: true, json: async () => ({ receipt_id: 7, payload_sha256: payloadSha256, durable_readback: true, replayed: false }) };
      }
      return { ok: true, json: async () => ({ receipt_id: 7, payload_sha256: payloadSha256, durable_readback: true }) };
    },
  });
  const result = await sink(evidence);
  assert.deepEqual(result, {
    receiptId: 7,
    payloadSha256: result.payloadSha256,
    durableReadback: true,
    replayed: false,
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'http://127.0.0.1:4120/v1/receipts');
  assert.equal(calls[0].body.request_id, requestId);
  assert.deepEqual(calls[0].body.evidence_bundle, bundle);
  assert.deepEqual(calls[0].body.veritas_attestation, attestation);
  assert.equal(calls[0].body.verification.decision.action, 'ADMIT_RECEIPT');
  assert.equal(calls[1].body.verification.decision.action, 'READ_RECEIPT');
});

test('rejects a non-UUID request id before transport', async () => {
  let calls = 0;
  const config = providers();
  config.requestIdProvider = async () => 'not-a-request-id';
  const sink = createReceiptAuthoritySink({
    endpoint: 'http://127.0.0.1:4120',
    tenant: 'tenant-a',
    producer: 'device-bridge',
    workId: 'work-1',
    ...config,
    fetchImpl: async () => { calls += 1; return { ok: true, json: async () => ({}) }; },
  });
  await assert.rejects(() => sink(evidence), /RECEIPT_REQUEST_ID_INVALID/);
  assert.equal(calls, 0);
});