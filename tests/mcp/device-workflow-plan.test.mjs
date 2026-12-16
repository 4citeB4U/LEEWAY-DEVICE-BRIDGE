import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../../apps/desktop/mcp-server.mjs';

test('MCP plans caller supplied data without device execution', async () => {
  const server = createServer({devices:new Map()}, {discoveryOnly:true});
  const client = new Client({name:'workflow-test',version:'1.0.0'});
  const [clientTransport,serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const result = await client.callTool({name:'device_workflow_plan',arguments:{
      deviceId:'d1',sequence:1,values:{online:true},
      steps:[{id:'s1',capability:'device.info',when:{key:'online',equals:true}}]
    }});
    const payload=JSON.parse(result.content[0].text);
    assert.equal(payload.state,'SIMULATION_ONLY');
    assert.equal(payload.execution,'NOT_RUN');
    assert.equal(payload.proposals.length,1);
  } finally {
    await client.close();
    await server.close();
  }
});
