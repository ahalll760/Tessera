const INTERRUPTED_SUFFIX = '\n\n[Generation paused when Tessarc was closed. Tap ↻ Retry to continue.]';

function recoverInterruptedChats(chats) {
  let recovered = false;
  const recoveredChats = (Array.isArray(chats) ? chats : []).map(chat => ({
    ...chat,
    messages: (Array.isArray(chat.messages) ? chat.messages : []).map(message => {
      if (message?.role !== 'assistant' || !message.pending) return message;
      recovered = true;
      const partial = typeof message.content === 'string' ? message.content.trim() : '';
      return {
        ...message,
        pending: false,
        content: partial
          ? `${partial}${INTERRUPTED_SUFFIX}`
          : 'Generation paused before a response arrived. Tap ↻ Retry to continue.'
      };
    })
  }));

  return { chats: recoveredChats, recovered };
}

module.exports = { recoverInterruptedChats };
