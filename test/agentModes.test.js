const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDemoSystemPrompt } = require('../api/demo-utils');

test('build mode asks the demo model for complete previewable implementations', () => {
  const prompt = buildDemoSystemPrompt({ agentMode: 'build', searchMode: 'auto', now: 'today' });
  assert.match(prompt, /hands-on software engineer/);
  assert.match(prompt, /html:app\.html/);
  assert.match(prompt, /never claim to have tested/);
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
