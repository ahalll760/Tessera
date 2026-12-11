const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/demo');

const responseMock = () => ({
  statusCode: 200,
  headers: {},
  body: null,
  setHeader(name, value) { this.headers[name] = value; return this; },
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; }
});

test('demo endpoint rejects non-POST requests with Allow header', async () => {
  const res = responseMock();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'POST');
});

test('demo endpoint validates body and size before accessing the provider', async () => {
  const invalid = responseMock();
  await handler({ method: 'POST', headers: {}, body: { messages: [] } }, invalid);
  assert.equal(invalid.statusCode, 400);

  const tooLarge = responseMock();
  await handler({ method: 'POST', headers: { 'content-length': String(5 * 1024 * 1024) }, body: {} }, tooLarge);
  assert.equal(tooLarge.statusCode, 413);

  const missingHeader = responseMock();
  await handler({ method: 'POST', headers: {}, body: { messages: [{ role: 'user', content: 'x'.repeat(40 * 1024) }] } }, missingHeader);
  assert.equal(missingHeader.statusCode, 413);
});
