/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.FORMULA.CONSUMER.TEST
TAG: LEEWAY.RUNTIME.INTERFACE.QUALIFICATION
AUTHORITY: Synthetic interface fixtures only.
*/

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createOriginalFormulaConsumer
} from '../../operator/hosting/original-formula-consumer.mjs';

const hash = 'a'.repeat(64);

const request = {
  adapterId: 'runtime-state-v1',
  traceId: 'qualification-001',
  input: {
    stateRows: Array.from(
      { length: 16 },
      () => [1,1,1,1,1,1]
    ),
    ranges: Array.from(
      { length: 6 },
      () => [0,1]
    )
  }
};

const readbackRequest = {
  requestId: request.traceId,
  formulaId: 'LEEWAY-FORMULA-v1.0',
  resultHash: hash,
  deviceId: 'qualification-device',
  ownerSubject: 'qualification-owner'
};

function fixture(overrides = {}) {

  return {
    client: {
      async health() {
        return {
          formula: 'LEEWAY-FORMULA-v1.0',
          status: 'LEEWAY_FORMULA_V1_PASS',
          goldenVectorPass: true,
          specValid: true,
          adapterRegistryPass: true,
          kernelIntegrity: 'VERIFIED_AT_STARTUP'
        };
      },

      async evaluate(input, provenance) {
        assert.deepEqual(input, request);
        assert.equal(provenance.source, 'fixture');

        return {
          runtimeExecutionState: 'EXECUTED',
          result: {
            formulaId: 'LEEWAY-FORMULA-v1.0',
            adapterId: input.adapterId,
            inputHash: hash,
            resultHash: hash,
            receiptPath: 'fixture-receipt.json',
            decimalState: [69,0,1,68,67,66],
            base64State: ['BF','A','B','BE','BD','BC']
          }
        };
      }
    },

    async resolveTrustedProvenance(input) {
      return {
        requestId: input.traceId,
        source: 'fixture',
        mapping: 'qualification',
        authorization: 'test-only'
      };
    },

    async readOriginalEvaluation(input) {
      return {
        verified: true,
        originalAuthorityReadbackVerified: true,
        requestId: input.requestId,
        resultHash: input.resultHash,
        receiptSha256: hash
      };
    },

    ...overrides
  };
}

test('consumer exposes exact Runtime Formula interface',
async () => {
  const provider =
    createOriginalFormulaConsumer(fixture());

  assert.deepEqual(
    Object.keys(provider).sort(),
    [
      'authority',
      'health',
      'evaluate',
      'readbackEvaluation'
    ].sort()
  );

  assert.equal(
    provider.authority,
    'leeway-formula-fabric'
  );

  await provider.health();
});

test('Runtime single-argument evaluation uses host provenance',
async () => {
  const provider =
    createOriginalFormulaConsumer(fixture());

  const result = await provider.evaluate(request);

  assert.deepEqual(
    result.decimalState,
    [69,0,1,68,67,66]
  );
});

test('missing trusted provenance provider is rejected',
() => {
  assert.throws(
    () => createOriginalFormulaConsumer(
      fixture({ resolveTrustedProvenance: null })
    ),
    /TRUSTED_PROVENANCE_RESOLVER_REQUIRED/
  );
});

test('foreign request provenance cannot reach evaluator',
async () => {
  let evaluated = false;
  const options = fixture({
    async resolveTrustedProvenance() {
      return {
        requestId: 'foreign-request',
        source: 'fixture',
        mapping: 'qualification',
        authorization: 'test-only'
      };
    }
  });

  options.client.evaluate = async () => {
    evaluated = true;
  };

  const provider =
    createOriginalFormulaConsumer(options);

  await assert.rejects(
    provider.evaluate(request),
    /TRUSTED_FORMULA_PROVENANCE_INVALID/
  );

  assert.equal(evaluated, false);
});

test('health cannot substitute missing kernel integrity',
async () => {
  const options = fixture();
  const originalHealth = options.client.health;

  options.client.health = async () => {
    const result = await originalHealth();
    delete result.kernelIntegrity;
    return result;
  };

  const provider =
    createOriginalFormulaConsumer(options);

  await assert.rejects(
    provider.health(),
    /ORIGINAL_FORMULA_HEALTH_INVALID/
  );
});

test('original readback is correlated with Runtime request',
async () => {
  const provider =
    createOriginalFormulaConsumer(fixture());

  const result = await provider.readbackEvaluation(
    readbackRequest
  );

  assert.equal(result.requestId, request.traceId);
  assert.equal(result.receiptSha256, hash);
});

test('foreign readback is rejected',
async () => {
  const provider =
    createOriginalFormulaConsumer(fixture({
      async readOriginalEvaluation() {
        return {
          verified: true,
          originalAuthorityReadbackVerified: true,
          requestId: 'foreign-request',
          resultHash: hash,
          receiptSha256: hash
        };
      }
    }));

  await assert.rejects(
    provider.readbackEvaluation(readbackRequest),
    /ORIGINAL_FORMULA_READBACK_INVALID/
  );
});

test('missing original receipt authority is rejected',
() => {
  assert.throws(
    () => createOriginalFormulaConsumer(
      fixture({ readOriginalEvaluation: null })
    ),
    /ORIGINAL_RECEIPT_AUTHORITY_REQUIRED/
  );
});
