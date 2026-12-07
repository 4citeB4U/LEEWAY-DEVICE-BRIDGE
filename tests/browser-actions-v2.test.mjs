import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const base=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','apps','extension');
const js=p=>readFileSync(path.join(base,p),'utf8');

test('explicit browser actions route through the existing tab APIs',async()=>{
  const calls=[]; let listener;
  const api={
    runtime:{id:'ext-id',onMessage:{addListener:f=>{listener=f}},lastError:null,connectNative:()=>{let messageListener,disconnectListener; const port={onMessage:{addListener:f=>{messageListener=f}},onDisconnect:{addListener:f=>{disconnectListener=f}},postMessage:message=>{if(message.type==='leeway.extension.hello') messageListener({type:'leeway.extension.hello-ack',version:2,authenticated:true,sessionId:'native-session',capabilities:['page.excerpt.submit'],ownerSubject:'owner-1',tenantId:'tenant-1',browserInstanceId:'browser-1',deviceId:'pc-primary'});},disconnect:()=>disconnectListener?.()}; return port;}},
    storage:{local:{get:(key,cb)=>cb({}),set:(_value,cb)=>cb?.(),remove:(_key,cb)=>cb?.()}},
    action:{onClicked:{addListener(){}}},
    tabs:{update:(id,change,cb)=>{calls.push(['update',id,change]);cb({id,...change})},captureVisibleTab:(windowId,opts,cb)=>{calls.push(['capture',windowId,opts]);cb('data:image/png;base64,abcdef0123456789') }},
    bookmarks:{create:(item,cb)=>{calls.push(['bookmark',item]);cb({id:'b1',...item})}},
    scripting:{executeScript:(details,cb)=>{calls.push(['script',details]);cb(details.func?[{result:'bounded page text'}]:[])}}
  };
  const context={URL,crypto:{randomUUID:()=>`approval-${calls.length}`},chrome:api,globalThis:null,console,setTimeout,clearTimeout}; context.globalThis=context;
  vm.runInNewContext(js('browser-polyfill.js'),context);
  vm.runInNewContext(js('session-security.js'),context);
  vm.runInNewContext(js('background.js'),context);
  const sender={id:'ext-id',tab:{id:7,windowId:3,url:'https://example.com/start',title:'Start'}};
  await new Promise(resolve=>listener({type:'LEEWAY_V2_CONNECT',payload:{}},sender,resolve));
  const arm=()=>new Promise(resolve=>listener({type:'LEEWAY_V2_APPROVE_BROWSER_SESSION',payload:{}},sender,resolve));
  const call=payload=>new Promise(resolve=>listener({type:'LEEWAY_V2_BROWSER_ACTION',payload},sender,resolve));
  const approved=async (payload, operationId)=>{const a=await arm(); assert.equal(a.ok,true); return call({...payload,operationId});};
  const nav=await approved({action:'navigate',url:'https://example.com/next'},'op-nav'); assert.equal(nav.ok,true);
  const mark=await approved({action:'bookmark'},'op-bookmark'); assert.equal(mark.result.id,'b1');
  const shot=await approved({action:'capture_visible'},'op-shot'); assert.match(shot.result.dataUrl,/^data:image\/png/);
  const text=await approved({action:'read_page'},'op-page'); assert.equal(text.result.text,'bounded page text');
  assert.equal(calls[0][0],'update'); assert.equal(calls[1][0],'bookmark'); assert.equal(calls[2][0],'capture');
  assert.ok(calls.some(x=>x[0]==='script' && typeof x[1].func==='function'));
  const denied=await approved({action:'navigate',url:'javascript:alert(1)'},'op-denied'); assert.equal(denied.ok,false);
  const unapproved=await new Promise(resolve=>listener({type:'LEEWAY_V2_REVOKE_BROWSER_SESSION',payload:{}},sender,resolve)); assert.equal(unapproved.ok,true);
  const deniedAfterRevoke=await call({action:'navigate',url:'https://example.com/no',operationId:'op-after-revoke'}); assert.equal(deniedAfterRevoke.ok,false); assert.match(deniedAfterRevoke.error,/SESSION_APPROVAL_REQUIRED/);
});
