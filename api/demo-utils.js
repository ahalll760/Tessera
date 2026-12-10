const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 2000;
const AGENT_MODES = new Set(['auto', 'build', 'research']);
const SEARCH_MODES = new Set(['auto', 'plan_search', 'allow_followup', 'final_only']);

const buildDemoSystemPrompt = ({ agentMode, searchMode, now }) => {
  const mode = AGENT_MODES.has(agentMode) ? agentMode : 'auto';
  const step = SEARCH_MODES.has(searchMode) ? searchMode : 'auto';
  let prompt = `You are Tessarc in Free Demo Mode, powered by Gemini. Current date/time: ${now}. Be helpful and match the user's language. If live search results or webpage content are included, answer from those facts. Format code cleanly using markdown code fences, or use [[[FILE:filename.ext]]] ... [[[/FILE]]] only when explicitly asked to create a file.`;

  if (mode === 'build') {
    prompt += ' BUILD MODE: Act as a hands-on software engineer. For implementation requests, make reasonable assumptions, then deliver a complete working solution. Prefer a self-contained HTML app when it fits; label runnable code fences with a filename such as `html:app.html` so Tessarc can preview it. Include run instructions and never claim to have tested code you did not run.';
  }

  if (mode === 'research') {
    if (step === 'plan_search' || step === 'auto') {
      prompt += ' RESEARCH MODE: Reply ONLY with a search plan tag, no other text: [[SEARCH:focused query one | focused query two]]. Use up to three independent queries and include the current year for time-sensitive topics.';
    } else if (step === 'allow_followup') {
      prompt += ' RESEARCH MODE: Review the live search results. If a critical fact is still missing or sources conflict, reply ONLY with one refined [[SEARCH:query]] tag. Otherwise answer fully using the available evidence.';
    } else if (step === 'final_only') {
      prompt += ' RESEARCH MODE: Synthesize the live search results accurately, distinguish verified facts from uncertainty, and do not output tool tags.';
    }
  }

  return prompt;
};

const normalizeMessages = (messages) => {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return { error: `Messages must be an array containing between 1 and ${MAX_MESSAGES} items.` };
  }

  const normalized = [];
  for (const message of messages) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      return { error: 'Each message must be an object.' };
    }
    if (message.role !== 'user' && message.role !== 'assistant') {
      return { error: 'Message roles must be user or assistant.' };
    }
    if (typeof message.content !== 'string' || !message.content.trim()) {
      return { error: 'Each message must include non-empty text.' };
    }
    normalized.push({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content.slice(0, MAX_MESSAGE_CHARS) }]
    });
  }

  return { messages: normalized.slice(-4) };
};

module.exports = { MAX_MESSAGES, MAX_MESSAGE_CHARS, normalizeMessages, buildDemoSystemPrompt };
