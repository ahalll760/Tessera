const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDemoSystemPrompt } = require('../api/demo-utils');
const { CODING_INSTRUCTIONS, BUILD_MODE_INSTRUCTIONS } = require('../src/codingInstructions');

test('build mode prioritizes complete implementations in the requested stack', () => {
  const prompt = buildDemoSystemPrompt({ agentMode: 'build', searchMode: 'auto', now: 'today' });
  assert.match(prompt, /senior software engineer/);
  assert.match(prompt, /html:app\.html/);
  assert.match(prompt, /never claim to have executed or tested/);
  assert.match(prompt, /simplest suitable option rather than defaulting automatically to HTML/);
});

test('all modes include practical debugging, implementation, safety, and verification guidance', () => {
  const prompt = buildDemoSystemPrompt({ agentMode: 'auto', searchMode: 'auto', now: 'today' });
  for (const instruction of [
    'trace the reported symptom to a likely root cause',
    'complete, internally consistent code',
    'Never put secrets in client code',
    'tests you recommend from tests actually run'
  ]) assert.ok(prompt.includes(instruction), `expected shared coding guidance: ${instruction}`);
  assert.ok(CODING_INSTRUCTIONS.length > 500);
  assert.match(BUILD_MODE_INSTRUCTIONS, /Match the user's existing language and framework/);
});

test('coding guidance distinguishes Roblox Luau from plain Lua and includes safety context', () => {
  const prompt = buildDemoSystemPrompt({ agentMode: 'build', searchMode: 'auto', now: 'today' });
  assert.match(prompt, /For Lua and Luau, use the exact requested dialect/);
  assert.match(prompt, /If the user says Roblox, treat it as Luau/);
  assert.match(prompt, /do not assume Roblox for plain Lua/);
  assert.match(prompt, /validate RemoteEvent\/RemoteFunction inputs/);
  assert.match(prompt, /Lua 5\.1, 5\.4, or LuaJIT/);
  assert.match(prompt, /label fences `lua` or `luau`/);
});

test('research mode creates a search plan, then synthesizes results without leaking tool tags', () => {
  const plan = buildDemoSystemPrompt({ agentMode: 'research', searchMode: 'plan_search', now: 'today' });
  const final = buildDemoSystemPrompt({ agentMode: 'research', searchMode: 'final_only', now: 'today' });
  assert.match(plan, /\[\[SEARCH:focused query one \| focused query two\]\]/);
  assert.match(final, /Synthesize the live search results/);
  assert.match(final, /do not output tool tags/);
});

test('unknown mode values fall back safely to default chat instructions', () => {
  const prompt = buildDemoSystemPrompt({ agentMode: 'pretend-admin', searchMode: 'invalid', now: 'today' });
  assert.match(prompt, /Free Demo Mode/);
  assert.doesNotMatch(prompt, /BUILD MODE|RESEARCH MODE/);
});
