/** Pure state projection and workflow planning. No transport or device access. */
export function projectObservation(previous, observation) {
  if (!observation || typeof observation.deviceId !== 'string' || !observation.deviceId ||
      typeof observation.sourceId !== 'string' || !observation.sourceId ||
      !Number.isSafeInteger(observation.sequence) || observation.sequence < 0 ||
      !Number.isSafeInteger(observation.observedAtMs) || observation.observedAtMs < 0 ||
      !observation.values || typeof observation.values !== 'object' || Array.isArray(observation.values))
    throw new Error('INVALID_OBSERVATION');
  if (previous && (previous.deviceId !== observation.deviceId || previous.sourceId !== observation.sourceId))
    throw new Error('OBSERVATION_SCOPE_MISMATCH');
  if (previous && (observation.sequence <= previous.sequence || observation.observedAtMs < previous.observedAtMs))
    throw new Error('OBSERVATION_OUT_OF_ORDER');
  return structuredClone(observation);
}

// Resolve a bounded, declarative plan against a state snapshot. Each action is
// only a proposal and must pass the existing host admission path separately.
export function planWorkflow(steps, snapshot) {
  if (!Array.isArray(steps) || steps.length > 100 || !snapshot?.values)
    throw new Error('INVALID_WORKFLOW');
  const proposals = [];
  const ids = new Set();
  for (const step of steps) {
    if (!step || typeof step.id !== 'string' || !step.id || ids.has(step.id) ||
        typeof step.capability !== 'string' || !step.capability ||
        !step.when || typeof step.when.key !== 'string' ||
        !['string','number','boolean'].includes(typeof step.when.equals))
      throw new Error('INVALID_WORKFLOW_STEP');
    ids.add(step.id);
    if (Object.hasOwn(snapshot.values, step.when.key) && snapshot.values[step.when.key] === step.when.equals)
      proposals.push({stepId:step.id, capability:step.capability, deviceId:snapshot.deviceId,
        observationSequence:snapshot.sequence, state:'PROPOSED'});
  }
  return proposals;
}
