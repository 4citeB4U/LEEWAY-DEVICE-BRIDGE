#!/usr/bin/env node
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {runDeviceReadWorkflow} from '../operator/read-workflow.mjs';

// Host module is an operator-controlled local binding, never a device request.
const [hostModule, deviceId, ...capabilities] = process.argv.slice(2);
if (!hostModule || !path.isAbsolute(hostModule) || !deviceId || !capabilities.length) {
  console.error('Usage: node scripts/run-device-read-workflow.mjs <absolute-trusted-host-module> <device-id> <capability>...');
  process.exitCode = 2;
} else {
  try {
    const binding = await import(pathToFileURL(hostModule).href);
    if (typeof binding.createWorkflowHost !== 'function') throw new Error('HOST_FACTORY_REQUIRED');
    const host = await binding.createWorkflowHost();
    const result = await runDeviceReadWorkflow({deviceId,capabilities}, host);
    console.log(JSON.stringify(result));
    if (result.state !== 'COMPLETED') process.exitCode = 1;
  } catch (error) {
    console.error(/^[A-Z][A-Z0-9_]+$/.test(error.message) ? error.message : 'WORKFLOW_BINDING_FAILED');
    process.exitCode = 1;
  }
}
