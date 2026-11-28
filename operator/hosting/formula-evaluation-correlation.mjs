/*
LEEWAY HEADER - DO NOT REMOVE
REGION: LEEWAY.FORMULA.EVALUATION.CORRELATION
TAG: LEEWAY.ORIGINAL.DUAL.TRACE.BINDING
WHAT: Validate original Formula response and receipt correlation.
WHY: Preserve both caller and authority trace identities.
AUTHORITY: Evidence correlation only; not execution admission.
*/

import { createHash } from 'node:crypto';

const SHA256 = /^[a-f0-9]{64}$/i;
const FORMULA_ID = 'LEEWAY-FORMULA-v1.0';

export function correlateFormulaEvaluation({
  request,
  result,
  receiptBytes
} = {}) {

  if (!request ||
      typeof request.traceId !== 'string' ||
      !request.traceId ||
      !result ||
      result.formulaId !== FORMULA_ID ||
      result.adapterId !== request.adapterId ||
      result.requestedTraceId !== request.traceId ||
      typeof result.hostTraceId !== 'string' ||
      !result.hostTraceId ||
      !SHA256.test(result.inputHash || '') ||
      !SHA256.test(result.resultHash || '')) {

    throw Error('FORMULA_RESPONSE_CORRELATION_INVALID');
  }

  if (!Buffer.isBuffer(receiptBytes)) {
    throw Error('ORIGINAL_RECEIPT_BYTES_REQUIRED');
  }

  const receipt = JSON.parse(
    receiptBytes.toString('utf8')
  );

  if (
    receipt.schema !== 'leeway-proof-backed-receipt-schema' ||
    receipt.status !== 'completed' ||
    receipt.ok !== true ||
    receipt.formulaVersion !== FORMULA_ID ||
    receipt.adapterVersion !== request.adapterId ||
    receipt.traceId !== result.hostTraceId ||
    receipt.inputHash !== result.inputHash ||
    receipt.resultHash !== result.resultHash ||
    receipt.caller !== request.caller ||
    JSON.stringify(receipt.decimalState) !==
      JSON.stringify(result.decimalState) ||
    JSON.stringify(receipt.base64State) !==
      JSON.stringify(result.base64State)
  ) {
    throw Error('ORIGINAL_FORMULA_RECEIPT_MISMATCH');
  }

  return Object.freeze({
    schema: 'leeway.formula.evaluation-correlation.v1',
    requestId: request.traceId,
    hostTraceId: result.hostTraceId,
    formulaId: FORMULA_ID,
    adapterId: result.adapterId,
    receiptId: receipt.receiptId,
    inputHash: result.inputHash,
    resultHash: result.resultHash,
    receiptSha256: createHash('sha256')
      .update(receiptBytes)
      .digest('hex'),
    decimalState: [...result.decimalState],
    base64State: [...result.base64State],
    correlationVerified: true,
    independentVeritasVerified: false,
    productionAuthorized: false
  });
}
