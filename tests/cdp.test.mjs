import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect } from '../skills/figma-elementor-fidelity/scripts/cdp.mjs';

// Stands in for a Chrome whose debugger port is open but has listed no tab yet.
test('connect opens its own tab when Chrome lists none', async () => {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    const tab = { type: 'page', webSocketDebuggerUrl: `ws://127.0.0.1:${server.address().port}/tab` };
    response.end(JSON.stringify(request.method === 'PUT' ? tab : []));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    // The stand-in speaks no WebSocket, so reaching the tab ends in this error.
    await assert.rejects(connect(server.address().port), /cannot connect to Chrome/);
    assert.equal(requests[0], 'PUT /json/new?about:blank');
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
