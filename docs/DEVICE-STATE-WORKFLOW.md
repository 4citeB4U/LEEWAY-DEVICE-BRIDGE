# Device state and workflow integration

The Device Bridge owns device capability routing and platform authorization. Agent Skills owns planning instructions. Runtime Fabric owns execution composition. Formula, Veritas and receipt authorities retain their existing independent roles.

The portable source modules are operator/state-workflow.mjs and operator/scoped-admission.mjs. The former projects ordered observations and returns bounded proposals. The latter composes Device Operator admission with host-resolved principal, lease, capability tier, heartbeat and consent. Host callbacks must be supplied by trusted composition, never request JSON. Admission is a point-in-time decision and must be rechecked at the actual execution boundary. The host must bind lease and identity to the actual authenticated session and target.

MQTT, ROS 2, Viam, Home Assistant, n8n and behavior-tree systems are optional adapter bindings. None is installed or connected by these modules. Physical interlocks and safety-rated controls remain local to the qualified device. Existing execution gates remain mandatory.

Run node --test tests/scoped-admission.test.mjs tests/state-workflow.test.mjs from the repository root. These tests use fixtures and establish source behavior only.

## Model-independent execution

The deterministic runner is operator/read-workflow.mjs. Invoke scripts/run-device-read-workflow.mjs with an absolute path to an operator-controlled host module, device ID and one or more read capabilities. The module exports createWorkflowHost(), returning the existing governed Bridge instance, contextFor(deviceId, capability), and readReceipt(id). These bindings must come from the trusted runtime and durable receipt authority. The runner stops when admission or receipt readback fails. No LLM is required.

Only device.health, device.info and device.hardware.inventory are currently allowed. No physical mutation is enabled. A direct adapter diagnostic does not establish end-to-end C3 admission or independent Veritas.
