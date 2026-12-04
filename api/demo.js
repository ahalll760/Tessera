// Server-side limits. A web search uses 2 calls for 1 message, so these count calls, not messages.
const PER_IP_PER_DAY = 12;
const TOTAL_PER_DAY = 400;
const DAY_SECONDS = 86400;

// Shared counter when Upstash Redis / Vercel KV is connected. Otherwise counts live in this
// instance's memory, which resets on cold starts and is not shared between instances.
const memory = new Map();
const hit = async (key) => {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    const r = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([['INCR', key], ['EXPIRE', key, DAY_SECONDS * 2]])
    });
    const out = await r.json().catch(() => null);
    const count = out?.[0]?.result;
    if (!r.ok || typeof count !== 'number') throw new Error('Rate limit store unavailable.');
    return count;
  }
  if (memory.size > 5000) memory.clear();
  const count = (memory.get(key) || 0) + 1;
  memory.set(key, count);
  return count;
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { messages } = req.body || {};
    const geminiKey = process.env.DEMO_GEMINI_KEY;

    if (!geminiKey) {
      return res.status(500).json({ error: 'Demo key not configured in Vercel environment variables (DEMO_GEMINI_KEY).' });
    }

    const day = new Date().toISOString().slice(0, 10);
    const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
    // Check the visitor first so a blocked visitor can't use up the shared daily total.
    if (await hit(`demo:${day}:ip:${ip}`) > PER_IP_PER_DAY || await hit(`demo:${day}:total`) > TOTAL_PER_DAY) {
      return res.status(429).json({ error: 'Free demo limit reached for today. Add your own free Gemini key in Settings!' });
    }

    // Safety limits: keep last 4 turns & cap length to prevent quota abuse
    const recent = (messages || []).slice(-4).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '').slice(0, 2000) }]
    }));

    const now = new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
    const systemPrompt = `You are Tessarc in Free Demo Mode, powered by Gemini 4 Hydrogen. Current date/time: ${now}. You are smart, fast, witty, and helpful! Match the user's language and use emojis naturally 😂✨. If [LIVE WEB SEARCH RESULTS] or [LIVE WEBPAGE CONTENT] is included, answer directly from those facts and do not write raw URLs unless the user asks for links. Format code cleanly using markdown triple backticks, or wrap in [[[FILE:filename.ext]]] ... [[[/FILE]]] only if explicitly asked to create a file.`;

    const callGemini = async (modelId, generationConfig) => {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey.trim()
          },
          body: JSON.stringify({
            contents: recent,
            systemInstruction: { parts: [{ text: systemPrompt }] },
            generationConfig
          })
        }
      );
      const data = await response.json().catch(() => ({}));
      return { ok: response.ok && !data.error, status: response.status, data };
    };

    // Primary: Gemini 4 Hydrogen (MEDIUM thinking keeps demo snappy while protecting token budget)
    let attempt = await callGemini('gemini-4-hydrogen', {
      maxOutputTokens: 4096,
      thinkingConfig: { thinkingLevel: 'MEDIUM' }
    });

    // Automatic fallback to Gemini 3.5 Flash-Lite if Hydrogen free-tier RPM is temporarily busy
    if (!attempt.ok && (attempt.status === 429 || attempt.status === 503 || attempt.status === 404)) {
      attempt = await callGemini('gemini-3.5-flash-lite', {
        maxOutputTokens: 2048
      });
    }

    if (!attempt.ok) {
      return res.status(attempt.status || 500).json({
        error: attempt.data?.error?.message || 'Demo service busy. Add your own free Google Gemini key in Settings!'
      });
    }

    // Filter out internal thought parts so only the clean answer is returned
    const parts = attempt.data?.candidates?.[0]?.content?.parts || [];
    const text = parts.filter(p => !p.thought).map(p => p.text || '').join('') || '';

    return res.status(200).json({ text });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
