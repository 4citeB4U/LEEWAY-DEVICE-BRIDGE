import test from 'node:test';
import assert from 'node:assert/strict';
import {Bridge} from '../packages/protocol/index.mjs';
import {runDeviceReadWorkflow} from '../operator/read-workflow.mjs';

function fixture({deny=false,loseReceipt=false}={}) {
  const records=new Map(); let calls=0;
  const adapter={discover:async()=>['device.health','device.info'],
    execute:async capability=>{calls++; return {capability,healthy:true}}};
  const bridge=new Bridge([{id:'d1',grants:['device.health','device.info'],adapter}],{
    admission:async()=>!deny, receiptSink:async r=>{records.set(r.id,r)}
  });
  return {host:{bridge,contextFor:async()=>({}),readReceipt:async id=>loseReceipt?null:records.get(id)},
    count:()=>calls};
}
test('deterministic execution uses bridge and reads receipts',async()=>{
  const f=fixture();
  const result=await runDeviceReadWorkflow({deviceId:'d1',capabilities:['device.health','device.info']},f.host);
  assert.equal(result.state,'COMPLETED'); assert.equal(f.count(),2);
  assert.equal(result.results.length,2); assert.equal(result.independentVeritas,'NOT_ESTABLISHED');
});
test('denied admission stops before adapter',async()=>{
  const f=fixture({deny:true});
  const result=await runDeviceReadWorkflow({deviceId:'d1',capabilities:['device.health']},f.host);
  assert.equal(result.state,'BLOCKED'); assert.equal(f.count(),0);
});
test('missing receipt readback stops subsequent steps',async()=>{
  const f=fixture({loseReceipt:true});
  const result=await runDeviceReadWorkflow({deviceId:'d1',capabilities:['device.health','device.info']},f.host);
  assert.equal(result.state,'UNCONFIRMED'); assert.equal(f.count(),1);
});
test('rejects non-allowlisted capabilities before execution',async()=>{
  const f=fixture();
  await assert.rejects(runDeviceReadWorkflow({deviceId:'d1',capabilities:['device.ui.control']},f.host),/INVALID_READ_WORKFLOW/);
  assert.equal(f.count(),0);
});
