const test = require('node:test');
const assert = require('node:assert/strict');
const { SURPRISE_PROMPTS, pickSurprisePrompt } = require('../src/surprisePrompts');

test('surprise deck has several playful, distinct ideas', () => {
  assert.ok(SURPRISE_PROMPTS.length >= 6);
  assert.equal(new Set(SURPRISE_PROMPTS.map(item => item.title)).size, SURPRISE_PROMPTS.length);
  assert.ok(SURPRISE_PROMPTS.some(item => item.web), 'includes a live-web idea');
  assert.ok(SURPRISE_PROMPTS.every(item => ['auto', 'build', 'research'].includes(item.agentMode)));
});

test('surprise pick avoids repeating the last card', () => {
  const previous = 3;
  const picked = pickSurprisePrompt(() => previous / SURPRISE_PROMPTS.length, previous);
  assert.notEqual(picked.index, previous);
  assert.equal(picked.prompt, SURPRISE_PROMPTS[picked.index]);
});

test('surprise pick stays in range for edge random values', () => {
  assert.equal(pickSurprisePrompt(() => -10).index, 0);
  assert.equal(pickSurprisePrompt(() => 1).index, SURPRISE_PROMPTS.length - 1);
});
