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
  assert.throws(()=>resolveManagedDeviceMcpConfig({...env,LEEWAY_MANAGED_DEVICE_UPSTREAM:env.LEEWAY_MANAGED_DEVICE_BRIDGE_URL}),/MANAGED_BRIDGE_ROUTE_LOOP_DENIED/);
  assert.throws(()=>resolveManagedDeviceMcpConfig({...env,LEEWAY_MANAGED_DEVICE_UPSTREAM:'http://agent.example/mcp'}),/MANAGED_BRIDGE_URL_INVALID/);
});

test('managed ingress authenticates before forwarding bearer and MCP bytes to sovereign upstream',async t=>{
  const config=resolveManagedDeviceMcpConfig(env);
  const forwarded=[];
  const server=createManagedDeviceMcpServer({
    config,bridge,registryState,
    authenticateRead:req=>req.headers.authorization==='Bearer read',
    authenticateExecute:req=>req.headers.authorization==='Bearer execute',
    fetchImpl:async(url,options={})=>{
      if(new URL(url).pathname==='/readyz') return new Response('{"status":"READY"}',{status:200});
      forwarded.push({url:String(url),authorization:options.headers.authorization,body:Buffer.from(options.body).toString('utf8')});
      return new Response('{"jsonrpc":"2.0","id":1,"result":{"tools":[]}}',{status:200,headers:{'content-type':'application/json'}});
    },
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'});
  const call=authorization=>fetch(origin+'/mcp',{method:'POST',headers:{'x-forwarded-host':config.allowedHost,'content-type':'application/json',authorization},body});
  assert.equal((await call('Bearer denied')).status,401);
  assert.equal(forwarded.length,0);
  assert.equal((await call('Bearer read')).status,200);
  assert.equal(forwarded[0].authorization,'Bearer read');
  assert.equal(forwarded[0].url,env.LEEWAY_MANAGED_DEVICE_UPSTREAM);
  assert.equal((await fetch(origin+'/readyz')).status,200);
  const health=await (await fetch(origin+'/healthz')).json();
  assert.equal(health.deviceRegistry,'SOVEREIGN_RUNTIME_UPSTREAM');
  assert.equal(health.registrationState,'UPSTREAM_RUNTIME_BOUND');
  const metadata=await (await fetch(origin+'/.well-known/oauth-protected-resource/mcp')).json();
  assert.equal(metadata.resource,config.resource);
  assert.deepEqual(metadata.authorization_servers,[config.issuer]);
});
