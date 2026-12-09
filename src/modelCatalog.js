const normalizeOpenRouterCatalog = (data) => {
  if (!Array.isArray(data)) return [];

  return data
    .filter((model) => model?.id && !model.id.includes(':batch') && !model.id.startsWith('~'))
    .map((model) => ({
      id: model.id,
      name: (model.name || model.id)
        .replace(/^(Google|OpenAI|Anthropic|Meta|DeepSeek|Qwen|Mistral):\s*/i, '')
        .replace(/\s*\(free\)/i, ''),
      isVision: Array.isArray(model.architecture?.input_modalities)
        ? model.architecture.input_modalities.includes('image')
        : false,
      free: Number(model.pricing?.prompt) === 0 && Number(model.pricing?.completion) === 0,
      viaOpenRouter: true
    }));
};

const buildLiveProviders = (formatted, pinnedGoogle) => {
  const freeModels = [
    { id: 'openrouter/free', name: 'Auto-Router (Fast)', isVision: true, free: true, viaOpenRouter: true },
    ...formatted.filter((model) => model.free && model.id !== 'openrouter/free').slice(0, 20)
  ];
  const pinnedIds = new Set(pinnedGoogle.map((model) => model.id));
  const extraGoogle = formatted
    .filter((model) => !pinnedIds.has(model.id)
      && (model.id.startsWith('google/') || model.name.toLowerCase().includes('gemini') || model.name.toLowerCase().includes('hydrogen'))
      && !model.id.includes('2.0')
      && !model.id.includes('1.5'))
    .slice(0, 10);
  const pick = (predicate) => formatted.filter(predicate).slice(0, 10);

  return [
    { id: 'google', name: 'Google & Gemini (Free)', models: [...pinnedGoogle, ...extraGoogle] },
    { id: 'free_tier', name: '🌟 OpenRouter Free', models: freeModels },
    { id: 'openai', name: 'OpenAI · OpenRouter', models: pick((model) => model.id.startsWith('openai/')) },
    { id: 'anthropic', name: 'Claude · OpenRouter', models: pick((model) => model.id.startsWith('anthropic/')) },
    { id: 'deepseek', name: 'DeepSeek · OpenRouter', models: pick((model) => model.id.startsWith('deepseek/')) },
    { id: 'meta', name: 'Meta · OpenRouter', models: pick((model) => model.id.startsWith('meta-llama/')) },
    { id: 'alibaba', name: 'Qwen · OpenRouter', models: pick((model) => model.id.startsWith('qwen/')) }
  ].filter((provider) => provider.models.length > 0);
};

const routeForModel = (model, { geminiKey = '', anthropicKey = '' } = {}) => {
  const modelId = typeof model === 'string' ? model : model?.id || '';
  const viaOpenRouter = typeof model === 'object' && model?.viaOpenRouter === true;
  const isGeminiModel = !viaOpenRouter && modelId.startsWith('google/') && /gemini|hydrogen/.test(modelId);
  const isClaudeModel = !viaOpenRouter && modelId.startsWith('anthropic/');
  return {
    isGeminiModel,
    isClaudeModel,
    useDirectGemini: isGeminiModel && Boolean(geminiKey.trim()),
    useDirectClaude: isClaudeModel && Boolean(anthropicKey.trim())
  };
};

module.exports = { normalizeOpenRouterCatalog, buildLiveProviders, routeForModel };
