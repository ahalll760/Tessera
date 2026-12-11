const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 2000;
const MAX_INLINE_IMAGES = 64;
const MAX_INLINE_IMAGE_CHARS = 2 * 1024 * 1024;
const AGENT_MODES = new Set(['auto', 'build', 'research']);
const SEARCH_MODES = new Set(['auto', 'plan_search', 'allow_followup', 'final_only']);
const { CODING_INSTRUCTIONS, BUILD_MODE_INSTRUCTIONS } = require('../src/codingInstructions');

const buildDemoSystemPrompt = ({ agentMode, searchMode, now }) => {
  const mode = AGENT_MODES.has(agentMode) ? agentMode : 'auto';
  const step = SEARCH_MODES.has(searchMode) ? searchMode : 'auto';
  let prompt = `You are Tessarc in Free Demo Mode, powered by Gemini. Current date/time: ${now}. Be helpful and match the user's language. If live search results or webpage content are included, answer from those facts. Format code cleanly using markdown code fences, or use [[[FILE:filename.ext]]] ... [[[/FILE]]] only when explicitly asked to create a file.${CODING_INSTRUCTIONS}`;

  if (mode === 'build') {
    prompt += BUILD_MODE_INSTRUCTIONS;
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
  let imageCount = 0;
  for (const message of messages) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      return { error: 'Each message must be an object.' };
    }
    if (message.role !== 'user' && message.role !== 'assistant') {
      return { error: 'Message roles must be user or assistant.' };
    }
    if (typeof message.content !== 'string') {
      return { error: 'Each message must include text.' };
    }
    const images = message.images === undefined ? [] : message.images;
    if (!Array.isArray(images)) return { error: 'Message images must be an array.' };
    if (!message.content.trim() && images.length === 0) return { error: 'Each message must include text or an image.' };

    const parts = [];
    if (message.content.trim()) parts.push({ text: message.content.slice(0, MAX_MESSAGE_CHARS) });
    for (const image of images) {
      imageCount += 1;
      if (imageCount > MAX_INLINE_IMAGES) return { error: `A request can include at most ${MAX_INLINE_IMAGES} image frames.` };
      if (typeof image !== 'string' || image.length > MAX_INLINE_IMAGE_CHARS) {
        return { error: 'An attached image is invalid or too large.' };
      }
      const match = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/i);
      if (!match) return { error: 'Attached images must be JPEG, PNG, or WebP data.' };
      parts.push({ inlineData: { mimeType: match[1].toLowerCase(), data: match[2] } });
    }
    normalized.push({ role: message.role === 'assistant' ? 'model' : 'user', parts });
  }

  return { messages: normalized.slice(-4) };
};

module.exports = { MAX_MESSAGES, MAX_MESSAGE_CHARS, MAX_INLINE_IMAGES, normalizeMessages, buildDemoSystemPrompt };
