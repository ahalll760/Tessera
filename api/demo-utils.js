const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 2000;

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

module.exports = { MAX_MESSAGES, MAX_MESSAGE_CHARS, normalizeMessages };
