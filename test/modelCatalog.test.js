const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeOpenRouterCatalog, buildLiveProviders, routeForModel } = require('../src/modelCatalog');

test('normalizes OpenRouter models and marks their required route', () => {
  const models = normalizeOpenRouterCatalog([
    { id: 'google/gemini-test', name: 'Google: Gemini Test (free)', pricing: { prompt: '0', completion: '0' }, architecture: { input_modalities: ['text', 'image'] } },
    { id: '~hidden/model', name: 'Hidden', pricing: { prompt: '1', completion: '1' } },
    { id: 'x/model:batch', name: 'Batch' }
  ]);
  assert.equal(models.length, 1);
  assert.equal(models[0].name, 'Gemini Test');
  assert.equal(models[0].free, true);
  assert.equal(models[0].isVision, true);
  assert.equal(models[0].viaOpenRouter, true);
});

test('builds provider groups without losing OpenRouter routing metadata', () => {
  const catalog = normalizeOpenRouterCatalog([
    { id: 'openai/gpt-test', name: 'OpenAI: GPT Test', pricing: { prompt: '1', completion: '1' } },
    { id: 'meta-llama/llama-test', name: 'Meta: Llama Test', pricing: { prompt: '0', completion: '0' } }
  ]);
  const groups = buildLiveProviders(catalog, [{ id: 'google/gemini-pinned', name: 'Pinned' }]);
  const openai = groups.find((group) => group.id === 'openai').models[0];
  const free = groups.find((group) => group.id === 'free_tier').models;
  assert.equal(openai.viaOpenRouter, true);
  assert.equal(free[0].viaOpenRouter, true);
  assert.equal(groups.find((group) => group.id === 'google').models[0].viaOpenRouter, undefined);
});

test('uses direct provider keys only for pinned direct models', () => {
  assert.equal(routeForModel('google/gemini-pinned', { geminiKey: 'g' }).useDirectGemini, true);
  assert.equal(routeForModel({ id: 'google/gemini-live', viaOpenRouter: true }, { geminiKey: 'g' }).useDirectGemini, false);
  assert.equal(routeForModel({ id: 'anthropic/claude-live', viaOpenRouter: true }, { anthropicKey: 'a' }).useDirectClaude, false);
  assert.equal(routeForModel('anthropic/claude-pinned', { anthropicKey: 'a' }).useDirectClaude, true);
});
