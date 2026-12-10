// Spike: raw JSON-RPC stdio MCP server. ask_decision waits wait_seconds, returns "answered-by-app".
// env SPIKE_LOG: log file path. env SPIKE_ELICIT=1: send elicitation/create during the wait if client advertised it.
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
const LOG = process.env.SPIKE_LOG || '/dev/null';
const log = (m) => appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`);
const send = (o) => process.stdout.write(JSON.stringify(o) + '\n');
let clientCaps = {};
process.on('SIGTERM', () => { log('SIGTERM'); process.exit(0); });
process.stdin.on('end', () => { log('stdin end'); process.exit(0); });
createInterface({ input: process.stdin }).on('line', (line) => {
  let m; try { m = JSON.parse(line); } catch { return log('bad json'); }
  const keys = m.params ? Object.keys(m.params).join(',') : (m.result ? 'result:' + JSON.stringify(m.result) : '');
  log(`recv ${m.method ?? 'response'} id=${m.id ?? '-'} paramKeys=${keys}`);
  if (m.method === 'initialize') {
    clientCaps = m.params?.capabilities ?? {};
    log(`client capabilities fields: ${Object.keys(clientCaps).join(',')}`);
    send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'spike-wait', version: '0.0.1' } } });
  } else if (m.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'ask_decision', description: 'Ask the user a decision; blocks until answered.', inputSchema: { type: 'object', properties: { question: { type: 'string' }, wait_seconds: { type: 'number' } }, required: ['question', 'wait_seconds'] } }] } });
  } else if (m.method === 'tools/call') {
    const { question, wait_seconds } = m.params.arguments ?? {};
    log(`call start wait=${wait_seconds}`);
    if (process.env.SPIKE_ELICIT === '1' && clientCaps.elicitation) {
      send({ jsonrpc: '2.0', id: 9001, method: 'elicitation/create', params: { message: String(question), requestedSchema: { type: 'object', properties: { choice: { type: 'string' } } } } });
      log('sent elicitation/create');
    }
    setTimeout(() => { log('call done, replying'); send({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: 'answered-by-app' }] } }); }, wait_seconds * 1000);
  } else if (m.method === 'notifications/cancelled') log('CANCELLED ' + JSON.stringify(m.params));
  else if (m.id !== undefined && m.method) send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'no' } });
});
