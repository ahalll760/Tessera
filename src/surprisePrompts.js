const SURPRISE_PROMPTS = [
  {
    icon: '🕊️',
    title: 'Make a tiny game',
    prompt: 'Build a playful, one-screen HTML game about a very dramatic pigeon. Make it easy to play and delightfully silly.',
    agentMode: 'build'
  },
  {
    icon: '🍕',
    title: 'Explain the weird stuff',
    prompt: 'Explain how the internet works using a pizza-delivery analogy, then give me three fun quiz questions.',
    agentMode: 'auto'
  },
  {
    icon: '🧭',
    title: 'Go on a side quest',
    prompt: 'Give me a playful 10-minute creative quest I can do with ordinary things nearby. Keep it low-effort and surprising.',
    agentMode: 'auto'
  },
  {
    icon: '🪴',
    title: 'Write from a new POV',
    prompt: 'Write a very short, dramatic diary entry from the point of view of a houseplant that has just been moved two feet.',
    agentMode: 'auto'
  },
  {
    icon: '🧠',
    title: 'Connect the dots',
    prompt: 'Find three unexpected connections between octopuses, outer space, and everyday life. Make each one surprising but true.',
    web: true,
    agentMode: 'research'
  },
  {
    icon: '🪄',
    title: 'Make an idea real',
    prompt: 'Turn a wildly impractical idea into a funny, genuinely doable mini-project. Start by asking me what ridiculous idea I have.',
    agentMode: 'build'
  },
  {
    icon: '🎧',
    title: 'Make me a soundtrack',
    prompt: 'Invent a five-song soundtrack for an ordinary task like doing the dishes. Explain the mood arc without quoting lyrics.',
    agentMode: 'auto'
  },
  {
    icon: '🕵️',
    title: 'Solve a tiny mystery',
    prompt: 'Give me a short, fair-play mystery puzzle with three clues. Let me guess before revealing the answer.',
    agentMode: 'auto'
  }
];

function pickSurprisePrompt(random = Math.random, lastIndex = -1) {
  const validLast = Number.isInteger(lastIndex) && lastIndex >= 0 && lastIndex < SURPRISE_PROMPTS.length
    ? lastIndex
    : -1;
  const randomValue = Math.max(0, Math.min(0.999999999, Number(random()) || 0));
  let index = Math.floor(randomValue * SURPRISE_PROMPTS.length);
  if (index === validLast) index = (index + 1) % SURPRISE_PROMPTS.length;
  return { index, prompt: SURPRISE_PROMPTS[index] };
}

module.exports = { SURPRISE_PROMPTS, pickSurprisePrompt };
