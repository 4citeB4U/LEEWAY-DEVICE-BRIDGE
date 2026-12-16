// Deterministic read-only workflow execution through the existing Bridge.call.
// Host composition supplies authenticated context and durable receipt readback.
const READ_CAPABILITIES = new Set(['device.health', 'device.info', 'device.hardware.inventory']);

export async function runDeviceReadWorkflow({deviceId, capabilities}, host) {
  if (typeof deviceId !== 'string' || !deviceId || !Array.isArray(capabilities) ||
      capabilities.length < 1 || capabilities.length > 32 ||
      capabilities.some(cap => !READ_CAPABILITIES.has(cap)))
    throw new Error('INVALID_READ_WORKFLOW');
  if (typeof host?.bridge?.call !== 'function' || typeof host.contextFor !== 'function' ||
      typeof host.readReceipt !== 'function') throw new Error('TRUSTED_WORKFLOW_HOST_REQUIRED');
  const results = [];
  for (const capability of capabilities) {
    const context = await host.contextFor(deviceId, capability);
    if (!context) return {state:'BLOCKED', reason:'HOST_CONTEXT_REQUIRED', results};
    const response = await host.bridge.call(deviceId, capability, {}, context);
    if (!response.ok) return {state:'BLOCKED', reason:response.error ?? 'BRIDGE_DENIED',
      operationMayHaveExecuted:response.operationMayHaveExecuted ?? null, results};
    const receipt = response.receipt;
    if (!receipt?.id || !receipt.sha256 || receipt.deviceId !== deviceId ||
        receipt.capability !== capability || receipt.outcome !== 'PASS')
      return {state:'UNCONFIRMED', reason:'RECEIPT_INVALID', operationMayHaveExecuted:true, results};
    let stored;
    try { stored = await host.readReceipt(receipt.id); } catch { stored = null; }
    if (!stored || stored.sha256 !== receipt.sha256)
      return {state:'UNCONFIRMED', reason:'RECEIPT_READBACK_FAILED', operationMayHaveExecuted:true, results};
    results.push({capability, result:response.result, receiptId:receipt.id, receiptSha256:receipt.sha256,
      evidence:'HOST_RECEIPT_READBACK'});
  }
  return {state:'COMPLETED', results, independentVeritas:'NOT_ESTABLISHED'};
}
