/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.RUNTIME.FORMULA.CONSUMER
TAG: LEEWAY.ORIGINAL.FORMULA.AUTHORITY.INTERFACE
WHAT: Consume original Formula evaluation and readback.
WHY: Preserve one mathematical authority.
AUTHORITY: Engineering candidate, not production admission.
*/

const FORMULA_ID = 'LEEWAY-FORMULA-v1.0';
const SHA256 = /^[a-f0-9]{64}$/i;

const validText = value =>
  typeof value === 'string' &&
  value.trim().length > 0;

const validHash = value =>
  typeof value === 'string' &&
  SHA256.test(value);

export function createOriginalFormulaConsumer({
  client,
  resolveTrustedProvenance,
  readOriginalEvaluation
} = {}) {

  if (!client ||
      typeof client.health !== 'function' ||
      typeof client.evaluate !== 'function') {
    throw Error('ORIGINAL_FORMULA_CLIENT_REQUIRED');
  }

  if (typeof resolveTrustedProvenance !== 'function') {
    throw Error('TRUSTED_PROVENANCE_RESOLVER_REQUIRED');
  }

  if (typeof readOriginalEvaluation !== 'function') {
    throw Error('ORIGINAL_RECEIPT_AUTHORITY_REQUIRED');
  }

  return Object.freeze({

    authority: 'leeway-formula-fabric',

    async health() {

      const health = await client.health();

      if (health?.formula !== FORMULA_ID ||
          health.status !== 'LEEWAY_FORMULA_V1_PASS' ||
          health.goldenVectorPass !== true ||
          health.specValid !== true ||
          health.adapterRegistryPass !== true ||
          health.kernelIntegrity !== 'VERIFIED_AT_STARTUP') {
        throw Error('ORIGINAL_FORMULA_HEALTH_INVALID');
      }

      return health;
    },

    async evaluate(request) {

      if (!request ||
          !validText(request.traceId) ||
          !validText(request.adapterId)) {
        throw Error('FORMULA_REQUEST_CORRELATION_REQUIRED');
      }

      const immutableRequest = structuredClone(request);

      const provenance =
        await resolveTrustedProvenance(
          structuredClone(immutableRequest)
        );

      if (!provenance ||
          provenance.requestId !== immutableRequest.traceId ||
          !['source', 'mapping', 'authorization']
            .every(key => validText(provenance[key]))) {
        throw Error('TRUSTED_FORMULA_PROVENANCE_INVALID');
      }

      const evaluation = await client.evaluate(
        immutableRequest,
        {
          source: provenance.source,
          mapping: provenance.mapping,
          authorization: provenance.authorization
        }
      );

      const result = evaluation?.result;

      if (evaluation?.runtimeExecutionState !== 'EXECUTED' ||
          result?.formulaId !== FORMULA_ID ||
          result.adapterId !== immutableRequest.adapterId ||
          !validHash(result.inputHash) ||
          !validHash(result.resultHash) ||
          !validText(result.receiptPath) ||
          !Array.isArray(result.decimalState) ||
          result.decimalState.length !== 6 ||
          !result.decimalState.every(value =>
            Number.isInteger(value) &&
            value >= 0 && value <= 69
          ) ||
          !Array.isArray(result.base64State) ||
          result.base64State.length !== 6 ||
          !result.base64State.every(validText)) {
        throw Error('ORIGINAL_FORMULA_RESULT_INVALID');
      }

      // Preserve the exact Formula result.
      // Zero states remain zero. Runtime owns admission.
      return structuredClone(result);
    },

    async readbackEvaluation(request) {

      if (!request ||
          request.formulaId !== FORMULA_ID ||
          !validText(request.requestId) ||
          !validText(request.deviceId) ||
          !validText(request.ownerSubject) ||
          !validHash(request.resultHash)) {
        throw Error('FORMULA_READBACK_REQUEST_INVALID');
      }

      const expected = structuredClone(request);

      const original = await readOriginalEvaluation(
        structuredClone(expected)
      );

      if (original?.verified !== true ||
          original.originalAuthorityReadbackVerified !== true ||
          original.requestId !== expected.requestId ||
          original.resultHash !== expected.resultHash ||
          !validHash(original.receiptSha256)) {
        throw Error('ORIGINAL_FORMULA_READBACK_INVALID');
      }

      return structuredClone(original);
    }
  });
}
