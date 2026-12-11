const crypto = require('node:crypto');
const { normalizeMessages, buildDemoSystemPrompt } = require('./demo-utils');

const PER_IP_PER_DAY = 12;
const TOTAL_PER_DAY = 400;
const DAY_SECONDS = 86400;
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_TEXT_BYTES = 32 * 1024;
const memory = new Map();

const getRedisConfig = () => ({
  url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
});

const hit = async (key) => {
  const { url, token } = getRedisConfig();
  if (Boolean(url) !== Boolean(token)) throw new Error('Both Redis URL and token must be configured.');
  if (url && token) {
    const response = await fetch(`${url}/pipeline`, {
      method: 'POST',
      signal: AbortSignal.timeout(3000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([['INCR', key], ['EXPIRE', key, DAY_SECONDS * 2]])
    });
    const output = await response.json().catch(() => null);
    const count = output?.[0]?.result;
    if (!response.ok || typeof count !== 'number') throw new Error('Rate-limit store unavailable.');
    return count;
  }

  const now = Date.now();
  const current = memory.get(key);
  const count = current && current.expiresAt > now ? current.count + 1 : 1;
  memory.set(key, { count, expiresAt: now + DAY_SECONDS * 2 * 1000 });
  if (memory.size > 5000) {
    for (const [storedKey, value] of memory) {
      if (value.expiresAt <= now) memory.delete(storedKey);
    }
    while (memory.size > 5000) memory.delete(memory.keys().next().value);
  }
  return count;
};

const requestIp = (req) => {
  // Vercel provides x-real-ip. x-forwarded-for is retained for local/dev proxies.
  const header = req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown';
  const address = String(header).split(',')[0].trim().slice(0, 100) || 'unknown';
  return crypto.createHash('sha256').update(address).digest('hex');
};

const sendError = (res, status, message) => res.status(status).json({ error: message });

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendError(res, 405, 'Method not allowed.');
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return sendError(res, 413, 'Request body is too large.');
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return sendError(res, 400, 'Request body must be valid JSON.'); }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(res, 400, 'Request body must be a JSON object.');
  }
  const serializedBody = JSON.stringify(body);
  if (Buffer.byteLength(serializedBody, 'utf8') > MAX_BODY_BYTES) {
    return sendError(res, 413, 'Request body is too large. Select fewer or smaller media files.');
  }
  const textBytes = Array.isArray(body.messages)
    ? body.messages.reduce((sum, message) => sum + (typeof message?.content === 'string' ? Buffer.byteLength(message.content, 'utf8') : 0), 0)
    : 0;
  if (textBytes > MAX_TEXT_BYTES) return sendError(res, 413, 'Message text is too large.');
  const normalized = normalizeMessages(body.messages);
  if (normalized.error) return sendError(res, 400, normalized.error);

  const geminiKey = process.env.DEMO_GEMINI_KEY;
  if (!geminiKey?.trim()) return sendError(res, 503, 'Demo service is not configured. Add your own Gemini key in Settings.');

  try {
    const day = new Date().toISOString().slice(0, 10);
    const ipHash = requestIp(req);
    // Check the per-visitor limit first to avoid letting a blocked visitor consume shared quota.
    if (await hit(`demo:${day}:ip:${ipHash}`) > PER_IP_PER_DAY) {
      return sendError(res, 429, 'Free demo limit reached for today. Add your own Gemini key in Settings.');
    }
    if (await hit(`demo:${day}:total`) > TOTAL_PER_DAY) {
      return sendError(res, 429, 'The free demo is busy today. Add your own Gemini key in Settings.');
    }

    const now = new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
    const systemPrompt = buildDemoSystemPrompt({ agentMode: body.agentMode, searchMode: body.searchMode, now });

    const callGemini = async (modelId, generationConfig) => {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(25000),
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey.trim()
          },
          body: JSON.stringify({
            contents: normalized.messages,
            systemInstruction: { parts: [{ text: systemPrompt }] },
            generationConfig
          })
        }
      );
      const data = await response.json().catch(() => ({}));
      return { ok: response.ok && !data.error, status: response.status, data };
    };

    let attempt = await callGemini('gemini-4-hydrogen', {
      maxOutputTokens: 4096,
      thinkingConfig: { thinkingLevel: 'MEDIUM' }
    });
    if (!attempt.ok && [404, 429, 503].includes(attempt.status)) {
      attempt = await callGemini('gemini-3.5-flash-lite', { maxOutputTokens: 2048 });
    }

    if (!attempt.ok) {
      // Avoid returning upstream error bodies or configuration details to anonymous callers.
      return sendError(res, 503, 'The demo provider is temporarily unavailable. Try again later or add your own Gemini key.');
    }

    const parts = attempt.data?.candidates?.[0]?.content?.parts || [];
    const text = parts.filter((part) => !part.thought).map((part) => part.text || '').join('');
    if (!text) return sendError(res, 502, 'The demo provider returned an empty response. Try again.');
    return res.status(200).json({ text });
  } catch {
    return sendError(res, 503, 'The demo service is temporarily unavailable. Try again later.');
  }
};
