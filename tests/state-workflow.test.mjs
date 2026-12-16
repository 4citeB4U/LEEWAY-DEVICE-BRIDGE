import test from 'node:test';
import assert from 'node:assert/strict';
import {projectObservation,planWorkflow} from '../operator/state-workflow.mjs';
const observation={deviceId:'d',sourceId:'s',sequence:1,observedAtMs:100,values:{online:true}};
test('projects independent observation',()=>{
  const state=projectObservation(null,observation);
  state.values.online=false;
  assert.equal(observation.values.online,true);
});
test('rejects replay and scope changes',()=>{
  assert.throws(()=>projectObservation(observation,observation),/OUT_OF_ORDER/);
  assert.throws(()=>projectObservation(observation,{...observation,deviceId:'x'}),/SCOPE_MISMATCH/);
});
test('plans proposals without execution',()=>{
  const step={id:'s1',capability:'device.info',when:{key:'online',equals:true}};
  assert.equal(planWorkflow([step],observation)[0].state,'PROPOSED');
  assert.deepEqual(planWorkflow([{...step,when:{key:'online',equals:false}}],observation),[]);
  assert.throws(()=>planWorkflow([step,step],observation),/INVALID_WORKFLOW_STEP/);
});
