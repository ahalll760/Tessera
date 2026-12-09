const test = require('node:test');
const assert = require('node:assert/strict');
const { recoverInterruptedChats } = require('../src/chatPersistence');

test('recovers pending partial replies with retry guidance', () => {
  const source = [{
    id: 'chat-1',
    messages: [
      { role: 'user', content: 'Summarize this' },
      { role: 'assistant', content: 'A partial answer', pending: true }
    ]
  }];

  const { chats, recovered } = recoverInterruptedChats(source);
  assert.equal(recovered, true);
  assert.match(chats[0].messages[1].content, /^A partial answer\n\n\[Generation paused/);
  assert.equal(chats[0].messages[1].pending, false);
  assert.equal(source[0].messages[1].pending, true, 'does not mutate stored input');
});

test('recovers runs interrupted before the first token and leaves completed chats unchanged', () => {
  const { chats, recovered } = recoverInterruptedChats([
    { id: 'pending', messages: [{ role: 'assistant', content: '', pending: true }] },
    { id: 'done', messages: [{ role: 'assistant', content: 'Finished' }] }
  ]);

  assert.equal(recovered, true);
  assert.match(chats[0].messages[0].content, /paused before a response/);
  assert.equal(chats[1].messages[0].content, 'Finished');
});

test('handles invalid chat containers safely', () => {
  assert.deepEqual(recoverInterruptedChats(null), { chats: [], recovered: false });
});
