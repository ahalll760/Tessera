module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { messages } = req.body || {};
    const geminiKey = process.env.DEMO_GEMINI_KEY;

    if (!geminiKey) {
      return res.status(500).json({ error: 'Demo key not configured in Vercel environment variables (DEMO_GEMINI_KEY).' });
    }

    // Safety limits: keep last 4 turns & cap length to prevent quota abuse
    const recent = (messages || []).slice(-4).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '').slice(0, 2000) }]
    }));

    const now = new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
    const systemPrompt = `You are Tessarc in Free Demo Mode, powered by Gemini 4 Hydrogen. Current date/time: ${now}. You are smart, fast, witty, and helpful! Match the user's language and use emojis naturally 😂✨. If [LIVE WEB SEARCH RESULTS] or [LIVE WEBPAGE CONTENT] is included, answer directly from those facts and never write raw URLs in your reply. Format code cleanly using markdown triple backticks, or wrap in [[[FILE:filename.ext]]] ... [[[/FILE]]] only if explicitly asked to create a file.`;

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
