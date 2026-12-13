import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createManagedDeviceMcpServer, resolveManagedDeviceMcpConfig } from '../../operator/hosting/start-managed-device-mcp.mjs';

const env={
  LEEWAY_DEVICE_BRIDGE_CONFIG:'operator/hosting/managed-unenrolled.json',
  LEEWAY_MCP_AUTH_ISSUER:'https://issuer.example.test/',
  LEEWAY_MCP_AUDIENCE:'https://managed.example.test/mcp',
  LEEWAY_MANAGED_DEVICE_BRIDGE_URL:'https://managed-native.example.test/mcp',
  LEEWAY_MANAGED_DEVICE_UPSTREAM:'https://agent.example.ts.net/mcp',
  LEEWAY_MCP_OWNER_SUB:'397621082842543343',
  LEEWAY_MCP_TOKEN_AUDIENCES:'397633655821907183',
  PORT:'4278',
};

const bridge={deviceRegistry:null};
const registryState={authority:'TRUSTED_RUNTIME_DEVICE_REGISTRY',registrationState:'NO_REGISTERED_ADAPTERS',registeredDeviceCount:0,ready:true};

test('managed sovereign upstream is explicit HTTPS and cannot loop',()=>{
  const config=resolveManagedDeviceMcpConfig(env);
  assert.equal(config.upstream.href,env.LEEWAY_MANAGED_DEVICE_UPSTREAM);
  assert.equal(config.executionEnabled,true);
  assert.throws(()=>resolveManagedDeviceMcpConfig({...env,LEEWAY_MANAGED_DEVICE_UPSTREAM:env.LEEWAY_MANAGED_DEVICE_BRIDGE_URL}),/MANAGED_BRIDGE_ROUTE_LOOP_DENIED/);
  assert.throws(()=>resolveManagedDeviceMcpConfig({...env,LEEWAY_MANAGED_DEVICE_UPSTREAM:'http://agent.example/mcp'}),/MANAGED_BRIDGE_URL_INVALID/);
});

test('managed control plane stays local while authenticated device calls use the optional sovereign adapter',async t=>{
  const config=resolveManagedDeviceMcpConfig(env);
  const forwarded=[];
  const local=[];
  const server=createManagedDeviceMcpServer({
    config,bridge,registryState,
    authenticateRead:req=>req.headers.authorization==='Bearer read',
    authenticateExecute:req=>req.headers.authorization==='Bearer execute',
    localHandler:async(req,res)=>{
      local.push(req.body);
      res.writeHead(200,{'content-type':'application/json'});
      res.end(JSON.stringify({jsonrpc:'2.0',id:req.body.id,result:{tools:[{name:'device_health'}]}}));
    },
    fetchImpl:async(url,options={})=>{
      forwarded.push({url:String(url),authorization:options.headers.authorization,body:Buffer.from(options.body).toString('utf8')});
      return new Response('{"jsonrpc":"2.0","id":2,"result":{"content":[]}}',{status:200,headers:{'content-type':'application/json'}});
    },
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'});
  const call=authorization=>fetch(origin+'/mcp',{method:'POST',headers:{'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization},body});
  const denied=await call('Bearer denied');
  assert.equal(denied.status,401);
  assert.equal(denied.headers.get('www-authenticate'),
    'Bearer resource_metadata="https://managed-native.example.test/.well-known/oauth-protected-resource/mcp", scope="device.bridge.read"');
  assert.equal(forwarded.length,0);
  assert.equal((await call('Bearer read')).status,200);
  assert.equal(local.length,1);
  assert.equal(forwarded.length,0);
  const deviceBody=JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'device_health',arguments:{deviceId:'pc-primary'}}});
  assert.equal((await fetch(origin+'/mcp',{method:'POST',headers:{'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization:'Bearer read'},body:deviceBody})).status,200);
  assert.equal(forwarded[0].authorization,'Bearer read');
  assert.equal(forwarded[0].url,env.LEEWAY_MANAGED_DEVICE_UPSTREAM);
  const upgradeBody=JSON.stringify({jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'bridge_request_execute',arguments:{}}});
  const upgrade=await fetch(origin+'/mcp',{method:'POST',headers:{'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization:'Bearer read'},body:upgradeBody});
  assert.equal(upgrade.status,200);
  assert.equal(local.at(-1).params.name,'bridge_request_execute');
  assert.equal(forwarded.length,1);
  const executeBody=JSON.stringify({jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'device_process_execute',arguments:{deviceId:'pc-primary',command:'true'}}});
  const readExecution=await fetch(origin+'/mcp',{method:'POST',headers:{'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization:'Bearer read'},body:executeBody});
  assert.equal(readExecution.status,403);
  assert.equal((await readExecution.json()).error,'MCP_EXECUTION_SCOPE_REQUIRED');
  assert.equal(forwarded.length,1);
  const ownerExecution=await fetch(origin+'/mcp',{method:'POST',headers:{'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization:'Bearer execute'},body:executeBody});
  assert.equal(ownerExecution.status,200);
  assert.equal(forwarded[1].authorization,'Bearer execute');
  const codexBody=JSON.stringify({jsonrpc:'2.0',id:5,method:'tools/call',params:{
    name:'codex_task_execute',arguments:{deviceId:'pc-primary',arguments:{instruction:'Read-only status',timeoutMs:30000}}
  }});
  const readCodex=await fetch(origin+'/mcp',{method:'POST',headers:{'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization:'Bearer read'},body:codexBody});
  assert.equal(readCodex.status,403);
  assert.equal((await readCodex.json()).error,'MCP_EXECUTION_SCOPE_REQUIRED');
  assert.equal(forwarded.length,2);
  const ownerCodex=await fetch(origin+'/mcp',{method:'POST',headers:{'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization:'Bearer execute'},body:codexBody});
  assert.equal(ownerCodex.status,200);
  assert.equal(forwarded[2].authorization,'Bearer execute');
  assert.equal((await fetch(origin+'/readyz')).status,200);
  const health=await (await fetch(origin+'/healthz')).json();
  assert.equal(health.controlPlane,'READY');
  assert.equal(health.deviceDependency,'OPTIONAL');
  assert.equal(health.deviceRegistry,'TRUSTED_RUNTIME_DEVICE_REGISTRY');
  assert.equal(health.registrationState,'NO_REGISTERED_ADAPTERS');
  assert.equal(health.upstreamAdapter,'CONFIGURED_OPTIONAL');
  const metadata=await (await fetch(origin+'/.well-known/oauth-protected-resource/mcp')).json();
  assert.equal(metadata.resource,config.resource);
  assert.deepEqual(metadata.authorization_servers,[config.issuer]);
});

test('managed Bridge remains ready and returns local zero-device behavior when Windows is offline',async t=>{
  const config=resolveManagedDeviceMcpConfig(env);
  const local=[];
  const server=createManagedDeviceMcpServer({
    config,bridge,registryState,
    authenticateRead:()=>true,authenticateExecute:()=>false,
    localHandler:async(req,res)=>{
      local.push(req.body);
      res.writeHead(200,{'content-type':'application/json'});
      res.end(JSON.stringify({jsonrpc:'2.0',id:req.body.id,result:{content:[{type:'text',text:JSON.stringify({ok:false,error:'DEVICE_OFFLINE'})}],isError:true}}));
    },
    fetchImpl:async()=>{throw Error('WINDOWS_OFFLINE')},
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const headers={'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization:'Bearer read'};
  const init=await fetch(origin+'/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{}})});
  assert.equal(init.status,200);
  const call=await fetch(origin+'/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'device_health',arguments:{deviceId:'pc-primary'}}})});
  assert.equal(call.status,200);
  assert.equal(local.length,2);
  assert.equal((await fetch(origin+'/readyz')).status,200);
  const ready=await (await fetch(origin+'/readyz')).json();
  assert.equal(ready.controlPlane,'READY');
  assert.equal(ready.deviceDependency,'OPTIONAL');
  assert.equal(ready.deviceReachability,'NOT_REQUIRED_FOR_READINESS');
});
