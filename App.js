import React, { useState, useRef, useEffect, memo } from 'react';
import {
  StyleSheet, Text, View, TextInput, TouchableOpacity, Image,
  SafeAreaView, KeyboardAvoidingView, Platform, AppState,
  StatusBar, Modal, Pressable, Animated, ScrollView, Linking, Alert,
  useWindowDimensions
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
const { normalizeOpenRouterCatalog, buildLiveProviders, routeForModel } = require('./src/modelCatalog');
const { fetchUrlContent, readSSE, fetchLiveWeather, fetchSmartWebSearch, executeDeveloperPlugin, toAnthropicModelId } = require('./src/services/webTools');
const { loadCredentials, saveCredential, savePlugins, clearCredentials } = require('./src/storage/credentials');
const { recoverInterruptedChats } = require('./src/chatPersistence');
const { pickSurprisePrompt } = require('./src/surprisePrompts');
const { CODING_INSTRUCTIONS, BUILD_MODE_INSTRUCTIONS } = require('./src/codingInstructions');

// ===== constants =====
const GITHUB_URL = 'https://github.com/ahalll760/Tessera';
const PALETTE = Object.freeze({
  canvas: '#F4F6F3',
  panel: '#FFFFFF',
  text: '#202A27',
  muted: '#63716C',
  accent: '#176B61',
  outline: 'rgba(32,42,39,0.13)',
  scrim: 'rgba(32,42,39,0.42)'
});

const DEFAULT_PROVIDERS = [
  {
    id: 'google',
    name: 'Google & Gemini (Free)',
    models: [
      { id: 'google/gemini-4-hydrogen', name: 'Gemini 4 Hydrogen (Free • Smartest)', isVision: true, free: true },
      { id: 'google/gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite (500/Day Free)', isVision: true, free: true },
      { id: 'google/gemini-3.8-flash', name: 'Gemini 3.8 Flash (Deep Think)', isVision: true, free: true },
      { id: 'google/gemini-3.6-flash', name: 'Gemini 3.6 Flash (Free)', isVision: true, free: true },
      { id: 'google/gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite (Free)', isVision: true, free: true }
    ]
  },
  {
    id: 'free_tier',
    name: '🌟 OpenRouter Free',
    models: [
      { id: 'openrouter/free', name: 'Auto-Router (Fast)', isVision: true, free: true },
      { id: 'google/gemma-4-26b-a4b-it:free', name: 'Google Gemma 4', isVision: true, free: true },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', name: 'Llama 3.3 70B', free: true },
      { id: 'deepseek/deepseek-r1:free', name: 'DeepSeek R1', free: true }
    ]
  },
  {
    id: 'openai',
    name: 'OpenAI',
    models: [
      { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini', isVision: true },
      { id: 'openai/gpt-4o', name: 'GPT-4o', isVision: true },
      { id: 'openai/o3-mini', name: 'o3-mini' }
    ]
  },
  {
    id: 'anthropic',
    name: 'Claude (Paid)',
    models: [
      { id: 'anthropic/claude-sonnet-5.5', name: 'Claude Sonnet 5.5', isVision: true },
      { id: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', isVision: true }
    ]
  }
];

const PLUGINS_CONFIG = [
  {
    id: 'github',
    name: 'GitHub',
    icon: '🐙',
    desc: 'Inspect public/private repos, read repository files, and review issues.',
    tokenUrl: 'https://github.com/settings/personal-access-tokens/new?name=Tessarc&contents=read&issues=read',
    tokenPlaceholder: 'github_pat_...',
    tokenLabel: 'Fine-grained token (read-only)'
  },
  {
    id: 'vercel',
    name: 'Vercel',
    icon: '▲',
    desc: 'Check live deployments, domain routing, build states, and project statuses.',
    tokenUrl: 'https://vercel.com/account/tokens',
    tokenPlaceholder: 'vercel_token_...',
    tokenLabel: 'Vercel API Token'
  },
  {
    id: 'supabase',
    name: 'Supabase',
    icon: '⚡',
    desc: 'Inspect Supabase projects, regions, and database statuses.',
    tokenUrl: 'https://supabase.com/dashboard/account/tokens',
    tokenPlaceholder: 'sbp_...',
    tokenLabel: 'Personal Access Token'
  },
  {
    id: 'figma',
    name: 'Figma',
    icon: '❖',
    desc: 'Extract design tokens, page trees, and component structures from Figma files.',
    tokenUrl: 'https://www.figma.com/developers/api#access-tokens',
    tokenPlaceholder: 'figd_...',
    tokenLabel: 'Personal Access Token'
  }
];

const STARTER_PROMPTS = [
  { icon: '</>', title: 'Build a mini game', sub: 'A playable browser prototype', prompt: 'Build a polished, playable retro snake game as a complete HTML file called snake.html. Make it responsive and include keyboard and touch controls.', agentMode: 'build' },
  { icon: '⌘', title: 'Debug a problem', sub: 'Find the cause, then fix it', prompt: 'Act as my debugging partner. Ask me for the code and the exact error, then identify the root cause and show a minimal fix.', agentMode: 'build' },
  { icon: '＋', title: 'Create a small tool', sub: 'Turn an idea into something useful', prompt: 'Create a clean, useful single-file HTML tool for organizing a small project. Include a working interface, sensible empty states, and local-only saving.', agentMode: 'build' },
  { icon: '↗', title: 'Research a stack', sub: 'Compare options with current sources', prompt: 'Research the current best lightweight stack for building a small web app. Compare the trade-offs and recommend a practical starting point with sources.', web: true, agentMode: 'research' }
];

const AGENT_MODES = [
  { id: 'auto', label: 'Auto', icon: '✦' },
  { id: 'build', label: 'Build', icon: '</>' },
  { id: 'research', label: 'Research', icon: '⌕' }
];
const MAX_MEDIA_FILES = 8;

const EXT_MAP = { javascript: 'js', js: 'js', jsx: 'jsx', ts: 'ts', python: 'py', py: 'py', lua: 'lua', html: 'html', css: 'css', json: 'json', csv: 'csv', sql: 'sql', sh: 'sh', md: 'md', txt: 'txt' };
// ===== api/chat =====
// OpenRouter catalog IDs must stay on OpenRouter; direct keys are only used for pinned direct models.
const routeFor = (model, keys) => routeForModel(model, keys);

// Builds the function that performs one model call for a single sendMessage run.
const createModelCaller = ({
  selectedModel, apiKey, geminiKey, anthropicKey, userContext, plugins, isDemoMode, wantsLinks, agentMode,
  chatHistory, allFrames, urlContextText, controller, resetWatchdog, resetStream, pushChunk,
  getStreamText, setThinkingStatus, spendDemoCredit
}) => {
  const { isGeminiModel, useDirectGemini, useDirectClaude } = routeFor(selectedModel, { geminiKey, anthropicKey });

  return async (msgsToSend, useNativeWebPlugin, searchMode = 'auto') => {
    resetStream();
    resetWatchdog();

    const recentMsgs = msgsToSend.slice(-12).map((m, idx, arr) => ({
      ...m,
      images: idx >= arr.length - 2 ? m.images : []
    }));

    if (urlContextText && recentMsgs.length > 0 && msgsToSend === chatHistory) {
      const last = recentMsgs[recentMsgs.length - 1];
      recentMsgs[recentMsgs.length - 1] = {
        ...last,
        content: `${last.content}\n\n${urlContextText}`
      };
    }

    if (isDemoMode) {
      setThinkingStatus('⚡ Running Free Demo...');
      const res = await fetch('/api/demo', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: recentMsgs, agentMode, searchMode })
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data?.error || 'Demo service unavailable. Add your own free Gemini key in Settings!');

      if (msgsToSend === chatHistory) {
        spendDemoCredit();
      }

      return { raw: data.text || '', annotations: [] };
    }

    const now = new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
    let systemPrompt = `You are Tessarc, a smart, witty AI assistant powered by ${selectedModel.name}. Current date/time: ${now}. Trust this date over pre-training cutoffs. Match the user's tone and language naturally. Use emojis naturally 😂✨. If [LIVE WEBPAGE CONTENT] or [LIVE WEB SEARCH RESULTS] is included, ground your answer in those verified facts and NEVER claim you cannot browse links! If the user pastes code, explain/fix it directly—NEVER run weather/search tools on pasted code.\nCODE VS FILE RULE:\n1) If asked for code normally, output a standard markdown code block (\`\`\`lua ... \`\`\`).\n2) ONLY if asked to "put it in a file" or "create a file", wrap it in [[[FILE:filename.ext]]] and [[[/FILE]]].\n${wantsLinks ? 'The user asked for links, so include the full URLs that answer the request. Never invent one.' : 'Do not write raw URLs or bare website domain names in your reply unless the user asks for them (Tessarc displays clickable source pills).'}` + CODING_INSTRUCTIONS;

    if (agentMode === 'build') {
      systemPrompt += BUILD_MODE_INSTRUCTIONS;
    }

    if (searchMode === 'plan_search') {
      systemPrompt += `\nWEB SEARCH MODE IS ON: Before answering, output ONLY a multi-angle search tag breaking the user's request into 1 to 3 focused search queries separated by "|", including the current year when recency matters. Format strictly as:\n[[SEARCH:query 1 | query 2]]\nDo NOT write any other text yet.`;
    } else if (searchMode === 'allow_followup') {
      systemPrompt += `\nREFLECTION RULE: Review the [LIVE WEB SEARCH RESULTS] carefully. If a critical specific fact is still missing or sources conflict, you may output ONLY ONE refined follow-up tag: [[SEARCH:sharper follow-up query]]. Otherwise, synthesize a thorough, accurate final answer right now with zero tags!`;
    } else if (searchMode === 'final_only') {
      systemPrompt += `\nFINAL SYNTHESIS RULE: Do NOT output any [[SEARCH:...]], [[WEATHER:...]], or [[PLUGIN:...]] tags. Answer naturally and accurately using the provided live data.`;
    } else {
      systemPrompt += `\nLIVE TOOLS:\n- Current weather in a city: reply ONLY with [[WEATHER:CityName]].\n- Live facts, news, prices, recent releases, or anything after your knowledge cutoff: reply ONLY with [[SEARCH:specific query 1 | specific query 2]] (use 1 to 3 targeted sub-queries separated by "|").`;
    }

    // Real Developer Plugin Tools (GitHub, Vercel, Supabase, Figma)
    const pluginRules = [];
    if (plugins.github?.enabled && plugins.github?.token) {
      pluginRules.push('🐙 GitHub Connected: To list user repos reply ONLY with [[PLUGIN:github:repos]]. To inspect repo files or read a file reply ONLY with [[PLUGIN:github:owner/repo]] or [[PLUGIN:github:owner/repo/path/to/file]].');
    }
    if (plugins.vercel?.enabled && plugins.vercel?.token) {
      pluginRules.push('▲ Vercel Connected: To list projects reply ONLY with [[PLUGIN:vercel:projects]]. To check live deployments/builds reply ONLY with [[PLUGIN:vercel:deployments]].');
    }
    if (plugins.supabase?.enabled && plugins.supabase?.token) {
      pluginRules.push('⚡ Supabase Connected: To inspect projects/databases reply ONLY with [[PLUGIN:supabase:projects]].');
    }
    if (plugins.figma?.enabled && plugins.figma?.token) {
      pluginRules.push('❖ Figma Connected: To inspect a Figma file structure reply ONLY with [[PLUGIN:figma:FILE_KEY]].');
    }
    if (pluginRules.length > 0 && searchMode !== 'final_only') {
      systemPrompt += `\nCONNECTED DEVELOPER PLUGINS:\n${pluginRules.join('\n')}`;
    }

    if (userContext.trim() !== '') systemPrompt += `\nUser Context: ${userContext}`;

    const canStream = Platform.OS === 'web' && typeof ReadableStream !== 'undefined';

    if (useDirectGemini) {
      let gModel = selectedModel.id.replace('google/', '').split(':')[0].trim();
      if ((!gModel.startsWith('gemini') && !gModel.includes('hydrogen')) || gModel.includes('2.0') || gModel.includes('1.5')) {
        gModel = 'gemini-4-hydrogen';
      }
      const isHydrogen = gModel.includes('hydrogen');

      const contents = recentMsgs.map(m => {
        const parts = [];
        if (m.images?.length) {
          m.images.forEach(uri => {
            const b64 = uri.split(',')[1];
            if (b64) parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } });
          });
        }
        parts.push({ text: m.content });
        return { role: m.role === 'assistant' ? 'model' : 'user', parts };
      });

      // Gemini 4 Hydrogen shares output budget with thinking tokens, so give 16384 headroom
      // and use LOW thinking when planning a quick search query, HIGH for deep synthesis.
      const gBody = {
        contents,
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
          maxOutputTokens: isHydrogen ? 16384 : 8192,
          ...(isHydrogen ? {
            thinkingConfig: {
              thinkingLevel: searchMode === 'plan_search' ? 'LOW' : 'HIGH'
            }
          } : {})
        }
      };

      if (useNativeWebPlugin && allFrames.length === 0 && !urlContextText) {
        gBody.tools = [{ google_search: {} }];
      }

      const endpoint = canStream ? `${gModel}:streamGenerateContent?alt=sse` : `${gModel}:generateContent`;
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${endpoint}`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey.trim() },
        body: JSON.stringify(gBody)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `Google Gemini API Error: ${res.status}`);
      }

      if (canStream && res.body?.getReader) {
        let finishNote = '';
        let sawThought = false;
        const geminiAnn = [];
        await readSSE(res, (json) => {
          const cand = json.candidates?.[0];
          const parts = cand?.content?.parts || [];
          if (!sawThought && parts.some(p => p.thought)) {
            sawThought = true;
            setThinkingStatus(isHydrogen ? '🧠 Gemini 4 Hydrogen thinking...' : '🧠 Analyzing carefully...');
          }
          const txt = parts.filter(p => !p.thought).map(p => p.text || '').join('');
          pushChunk(txt);
          const gChunks = cand?.groundingMetadata?.groundingChunks || [];
          gChunks.forEach(ch => { if (ch?.web?.uri) geminiAnn.push({ url: ch.web.uri, title: ch.web.title }); });
          if (cand?.finishReason === 'SAFETY') finishNote = '\n\n[⚠️ Cut short by model safety filter]';
          else if (cand?.finishReason === 'MAX_TOKENS') finishNote = '\n\n[⚠️ Reached max output length]';
        }, resetWatchdog);
        pushChunk('', true);
        return { raw: getStreamText() + finishNote, annotations: geminiAnn };
      }

      const data = await res.json();
      const gChunks = data.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      return {
        raw: data.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '',
        annotations: gChunks.filter(ch => ch?.web?.uri).map(ch => ({ url: ch.web.uri, title: ch.web.title }))
      };
    }

    if (useDirectClaude) {
      const formattedMsgs = recentMsgs.map(m => m.images?.length ? ({
        role: m.role,
        content: [...m.images.map(url => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: url.split(',')[1] } })), { type: 'text', text: m.content }]
      }) : ({ role: m.role, content: m.content }));

      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'x-api-key': anthropicKey.trim(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: toAnthropicModelId(selectedModel.id), max_tokens: canStream ? 16000 : 8192, stream: canStream, system: systemPrompt, messages: formattedMsgs })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `Anthropic Error: ${res.status}`);
      }
      if (canStream && res.body?.getReader) {
        await readSSE(res, (json) => {
          if (json.type === 'content_block_delta' && json.delta?.text) pushChunk(json.delta.text);
        }, resetWatchdog);
        pushChunk('', true);
        return { raw: getStreamText(), annotations: [] };
      }
      const data = await res.json();
      return { raw: (data.content || []).filter(b => b.type === 'text').map(b => b.text).join(''), annotations: [] };
    }

    const openRouterMsgs = recentMsgs.map(m => m.images?.length ? ({
      role: m.role,
      content: [{ type: 'text', text: m.content }, ...m.images.map(url => ({ type: 'image_url', image_url: { url } }))]
    }) : ({ role: m.role, content: m.content }));

    const body = { model: selectedModel.id, stream: canStream, messages: [{ role: 'system', content: systemPrompt }, ...openRouterMsgs] };
    if (useNativeWebPlugin && allFrames.length === 0 && !urlContextText) body.plugins = [{ id: 'web', max_results: 4 }];

    // Only ever send the OpenRouter key to OpenRouter.
    const targetKey = apiKey.trim();
    if (!targetKey) throw new Error('Add an OpenRouter key in Settings to use this model.');
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${targetKey}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://tessarc.vercel.app', 'X-Title': 'Tessarc' },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `API Error: ${res.status}`);
    }
    if (canStream && res.body?.getReader) {
      const collectedAnn = [];
      let sawReasoning = false;
      await readSSE(res, (json) => {
        const delta = json.choices?.[0]?.delta;
        if (!sawReasoning && delta?.reasoning) { sawReasoning = true; setThinkingStatus('🧠 Reasoning through your prompt...'); }
        if (delta?.content) pushChunk(delta.content);
        const ann = delta?.annotations || json.choices?.[0]?.message?.annotations;
        if (Array.isArray(ann)) collectedAnn.push(...ann);
      }, resetWatchdog);
      pushChunk('', true);
      return { raw: getStreamText(), annotations: collectedAnn };
    }
    const data = await res.json().catch(() => ({}));
    return { raw: data.choices?.[0]?.message?.content || '', annotations: data.choices?.[0]?.message?.annotations || [] };
  };
};

// ===== utils/text =====
const cleanLinksAndExtractSources = (rawText, annotations = [], extraSources = [], { keepLinks = false } = {}) => {
  const sources = [...extraSources];
  const addSource = (url, title) => {
    if (!url || !url.startsWith('http')) return;
    const cleanUrl = url.replace(/[),.;]+$/, '');
    if (!sources.some(s => s.url === cleanUrl)) {
      let domain = cleanUrl;
      try { domain = new URL(cleanUrl).hostname.replace(/^www\./, ''); } catch {}
      sources.push({ url: cleanUrl, domain, title: title || domain });
    }
  };
  (annotations || []).forEach(a => {
    if (a?.url_citation?.url) addSource(a.url_citation.url, a.url_citation.title);
    else if (a?.url) addSource(a.url, a.title);
  });

  const isDomainOrNum = (lbl) => /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(lbl.trim()) || /^\d+$/.test(lbl.trim());
  const parts = (rawText || '').split(/(\[\[\[FILE:[\s\S]*?\]\]\][\s\S]*?\[\[\[\/FILE\]\]\]|```[\s\S]*?```)/g);
  const text = parts.map(part => {
    if (part.startsWith('```') || part.startsWith('[[[FILE:')) return part;
    let p = part
      // Strip any internal tool tags that leaked into the final text
      .replace(/\[\[(?:SEARCH|PLUGIN|WEATHER):[^\]]*\]\]/gi, '')
      .replace(/\(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)\)/g, (_, lbl, url) => { addSource(url, lbl); return keepLinks ? url : ''; });
    p = p.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, lbl, url) => {
      addSource(url, lbl);
      if (keepLinks) return isDomainOrNum(lbl) ? url : `${lbl}: ${url}`;
      return isDomainOrNum(lbl) ? '' : lbl;
    });
    if (!keepLinks) {
      p = p.replace(/(https?:\/\/[^\s]+)/g, (url) => { addSource(url); return ''; });
      p = p.split('\n').filter(line => !/^([a-z0-9-]+\.)+[a-z]{2,}\.?$/i.test(line.trim())).join('\n');
    } else {
      (p.match(/https?:\/\/[^\s<>"'`]+/g) || []).forEach(url => addSource(url));
    }
    return p.replace(/[ \t]{2,}/g, ' ').replace(/\(\s*\)/g, '');
  }).join('').trim();
  return { text, sources };
};

// True when the user is asking to be given a link. Pasted URLs don't count by themselves.
const userWantsLinks = (text) =>
  /\b(links?|urls?|websites?|web ?address(es)?)\b/i.test((text || '').replace(/https?:\/\/\S+/gi, ''));

// ===== utils/media =====
const downloadFile = (filename, content) => {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const compressImage = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new window.Image();
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale; canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.65));
    };
    img.onerror = () => reject(new Error('Could not read image.'));
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
});

const processVideo = (file) => new Promise((resolve, reject) => {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  video.preload = 'metadata'; video.muted = true; video.playsInline = true;
  video.onloadedmetadata = async () => {
    if (video.duration > 70) { URL.revokeObjectURL(url); return reject(new Error(`Video is ${Math.ceil(video.duration)}s. Max allowed is 70s.`)); }
    const stamps = [0.15, 0.4, 0.65, 0.88].map(p => Math.min(Math.max(0.1, video.duration - 0.1), video.duration * p));
    const frames = [], canvas = document.createElement('canvas');
    for (const time of stamps) {
      await new Promise((res) => {
        const timer = setTimeout(res, 1500);
        video.onseeked = () => {
          clearTimeout(timer);
          const scale = Math.min(1, 640 / Math.max(video.videoWidth || 640, video.videoHeight || 480));
          canvas.width = (video.videoWidth || 640) * scale; canvas.height = (video.videoHeight || 480) * scale;
          canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
          frames.push(canvas.toDataURL('image/jpeg', 0.6)); res();
        };
        video.currentTime = time;
      });
    }
    URL.revokeObjectURL(url);
    resolve({ frames, duration: Math.round(video.duration) });
  };
  video.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Unsupported video. Try MP4.')); };
  video.src = url; video.load();
});

// ===== styles =====
// ============================================================
//  TESSARC v3 DESIGN SYSTEM
//  Bright mineral canvas • deep teal accent • clear, layered workspace surfaces
//  Agent modes • live activity • preview-ready code artifacts
// ============================================================
const styles = StyleSheet.create({
  // ---------- shell ----------
  container: { flex: 1, flexDirection: 'column', backgroundColor: PALETTE.canvas, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0, minHeight: 0, overflow: 'hidden' },
  desktopCenter: { width: '100%', maxWidth: 980, alignSelf: 'center' },

  // ---------- main header ----------
  header: { borderBottomWidth: 1, borderBottomColor: PALETTE.outline, paddingVertical: 11, backgroundColor: PALETTE.canvas, flexShrink: 0 },
  headerInner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 12 },
  headerInnerNarrow: { paddingHorizontal: 10, gap: 8 },
  headerBrandCluster: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  headerBrandMark: { width: 36, height: 36, borderRadius: 12, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.outline, alignItems: 'center', justifyContent: 'center' },
  headerBrandMarkText: { color: PALETTE.accent, fontSize: 17, fontWeight: '900', letterSpacing: -0.8 },
  headerBrandText: { color: PALETTE.text, fontSize: 16, fontWeight: '800', letterSpacing: -0.5 },
  headerActionBtn: { width: 40, height: 40, borderRadius: 13, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.outline, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  headerActionGlyph: { color: PALETTE.text, fontSize: 18, fontWeight: '500' },
  modelBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: PALETTE.panel, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 14, maxWidth: 360, borderWidth: 1, borderColor: PALETTE.outline, flexShrink: 1, minWidth: 0 },
  liveDot: { width: 7, height: 7, borderRadius: 4, marginRight: 8, flexShrink: 0 },
  modelBtnText: { color: PALETTE.text, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  modelBtnChevron: { color: PALETTE.muted, fontSize: 11, marginLeft: 6 },

  // ---------- sub-screen header (settings / plugins) ----------
  subHeader: { borderBottomWidth: 1, borderBottomColor: PALETTE.panel, paddingVertical: 10 },
  subHeaderInner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, width: '100%', maxWidth: 820, alignSelf: 'center' },
  backCircle: { width: 38, height: 38, borderRadius: 12, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.panel, justifyContent: 'center', alignItems: 'center' },
  backGlyph: { color: PALETTE.text, fontSize: 17, fontWeight: '600' },
  subHeaderTitle: { color: PALETTE.text, fontSize: 17, fontWeight: '800', flex: 1, textAlign: 'center' },

  // ---------- model selection sheet ----------
  sheetBackdrop: { flex: 1, backgroundColor: PALETTE.scrim, justifyContent: 'flex-end', alignItems: 'center' },
  sheetContainer: { backgroundColor: PALETTE.canvas, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: PALETTE.panel, height: '78%', width: '100%', maxWidth: 640, paddingTop: 10 },
  sheetHandle: { width: 44, height: 4, borderRadius: 2, backgroundColor: PALETTE.panel, alignSelf: 'center', marginBottom: 12, flexShrink: 0 },
  sheetHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12, flexShrink: 0 },
  sheetTitle: { color: PALETTE.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  liveBadge: { backgroundColor: PALETTE.canvas, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, borderWidth: 1, borderColor: PALETTE.panel },
  liveBadgeText: { color: PALETTE.accent, fontSize: 10, fontWeight: '800' },
  sheetClosePill: { backgroundColor: PALETTE.panel, width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: PALETTE.panel },
  dropdownCloseBtn: { color: PALETTE.text, fontSize: 13, fontWeight: 'bold' },
  catalogHint: { color: PALETTE.muted, fontSize: 11, lineHeight: 16, paddingHorizontal: 18, paddingBottom: 8 },
  sheetSearchInput: { backgroundColor: PALETTE.panel, color: PALETTE.text, fontSize: 14, marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 14, borderWidth: 1, borderColor: PALETTE.panel, flexShrink: 0 },
  companyTabsWrap: { height: 46, flexShrink: 0, marginBottom: 8, justifyContent: 'center' },
  companyPill: { backgroundColor: PALETTE.panel, paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, borderColor: PALETTE.panel, justifyContent: 'center', alignItems: 'center' },
  companyPillActive: { backgroundColor: PALETTE.accent, borderColor: PALETTE.accent },
  companyPillText: { color: PALETTE.text, fontSize: 13, fontWeight: '600' },
  companyPillTextActive: { color: PALETTE.canvas, fontWeight: '800' },
  sheetList: { flex: 1, paddingHorizontal: 16 },
  emptySearchText: { color: PALETTE.muted, fontSize: 14, textAlign: 'center', padding: 30 },
  modelCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: PALETTE.panel, padding: 14, borderRadius: 16, marginBottom: 8, borderWidth: 1, borderColor: PALETTE.panel },
  modelCardActive: { backgroundColor: PALETTE.panel, borderColor: PALETTE.accent },
  modelCardTitle: { color: PALETTE.text, fontSize: 15, fontWeight: '600', marginBottom: 2 },
  modelCardTitleActive: { color: PALETTE.text },
  modelCardSub: { color: PALETTE.muted, fontSize: 11 },
  modelBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  visionBadge: { backgroundColor: PALETTE.panel, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  visionBadgeText: { fontSize: 11 },
  freeBadge: { backgroundColor: PALETTE.canvas, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: PALETTE.panel },
  freeBadgeText: { color: PALETTE.accent, fontSize: 10, fontWeight: '800' },
  radioCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: PALETTE.panel, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  radioCircleActive: { borderColor: PALETTE.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: PALETTE.accent },

  // ---------- sidebar drawer ----------
  menuOverlay: { flex: 1, flexDirection: 'row', backgroundColor: PALETTE.scrim },
  menuContent: { width: '80%', maxWidth: 320, backgroundColor: PALETTE.canvas, padding: 18, paddingTop: 46, borderRightWidth: 1, borderRightColor: PALETTE.panel },
  menuCloseArea: { flex: 1 },
  menuBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  menuBrandOrb: { width: 34, height: 34, borderRadius: 12, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.muted, justifyContent: 'center', alignItems: 'center' },
  menuBrandGlyph: { color: PALETTE.accent, fontSize: 16, fontWeight: '700' },
  menuBrandName: { color: PALETTE.text, fontSize: 18, fontWeight: '800', flex: 1, letterSpacing: -0.3 },
  menuCloseBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.panel, justifyContent: 'center', alignItems: 'center' },
  menuCloseTxt: { color: PALETTE.text, fontSize: 12, fontWeight: '700' },
  newChatBtn: { backgroundColor: PALETTE.accent, paddingVertical: 13, borderRadius: 14, alignItems: 'center', marginBottom: 20 },
  newChatBtnText: { color: PALETTE.canvas, fontSize: 15, fontWeight: '800' },
  historyLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  historyHeading: { color: PALETTE.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  historyCount: { color: PALETTE.muted, fontSize: 11, fontWeight: '700' },
  chatListScroll: { flex: 1 },
  emptyHistoryText: { color: PALETTE.muted, fontSize: 13, fontStyle: 'italic' },
  historyItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, paddingHorizontal: 10, borderRadius: 12, marginBottom: 2 },
  activeHistoryItem: { backgroundColor: PALETTE.panel },
  historyItemBar: { width: 3, height: 16, borderRadius: 2, backgroundColor: 'transparent' },
  historyItemBarOn: { backgroundColor: PALETTE.accent },
  historyItemText: { color: PALETTE.text, fontSize: 14, flex: 1 },
  activeHistoryItemText: { color: PALETTE.text, fontWeight: '600' },
  deleteBtn: { padding: 4 },
  deleteBtnText: { color: PALETTE.muted, fontSize: 12 },
  menuFooter: { borderTopWidth: 1, borderTopColor: PALETTE.panel, paddingTop: 10, gap: 2 },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  menuRowIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.panel, justifyContent: 'center', alignItems: 'center' },
  menuRowIconGlyph: { fontSize: 14 },
  settingsRowText: { color: PALETTE.text, fontSize: 14, fontWeight: '600', flex: 1 },
  activePillSmall: { backgroundColor: PALETTE.canvas, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, borderWidth: 1, borderColor: PALETTE.panel },
  activePillSmallTxt: { color: PALETTE.accent, fontSize: 11, fontWeight: '800' },

  // ---------- settings screen ----------
  settingsContent: { padding: 18 },
  privacyBanner: { backgroundColor: PALETTE.canvas, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: PALETTE.panel, marginBottom: 14 },
  privacyBannerTitle: { color: PALETTE.accent, fontSize: 13, fontWeight: '800', marginBottom: 4 },
  privacyBannerBody: { color: PALETTE.muted, fontSize: 12, lineHeight: 18 },
  eyeToggle: { alignSelf: 'flex-start', backgroundColor: PALETTE.panel, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: PALETTE.panel, marginBottom: 14 },
  eyeToggleText: { color: PALETTE.text, fontSize: 12, fontWeight: '700' },
  settingsCard: { backgroundColor: PALETTE.panel, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: PALETTE.panel, marginBottom: 14 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' },
  sectionLabel: { color: PALETTE.muted, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  freeDayBadge: { backgroundColor: PALETTE.canvas, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: PALETTE.panel },
  freeDayBadgeText: { color: PALETTE.accent, fontSize: 10, fontWeight: '900' },
  paidBadge: { backgroundColor: PALETTE.canvas, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: PALETTE.panel },
  paidBadgeText: { color: PALETTE.muted, fontSize: 10, fontWeight: '900' },
  universalBadge: { backgroundColor: PALETTE.panel, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: PALETTE.muted },
  universalBadgeText: { color: PALETTE.text, fontSize: 10, fontWeight: '900' },
  helperText: { color: PALETTE.muted, fontSize: 13, marginBottom: 12, lineHeight: 18 },
  keyInput: { backgroundColor: PALETTE.canvas, color: PALETTE.text, fontSize: 14, padding: 15, borderRadius: 12, borderWidth: 1, borderColor: PALETTE.panel, marginBottom: 12 },
  linkButton: { backgroundColor: PALETTE.panel, paddingVertical: 12, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: PALETTE.panel },
  linkButtonText: { color: PALETTE.accent, fontSize: 14, fontWeight: '700' },
  dangerButton: { backgroundColor: PALETTE.canvas, borderWidth: 1, borderColor: PALETTE.panel, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, alignItems: 'center' },
  dangerButtonText: { color: PALETTE.muted, fontSize: 13, fontWeight: '800' },
  contextInput: { backgroundColor: PALETTE.canvas, color: PALETTE.text, fontSize: 15, minHeight: 120, padding: 15, borderRadius: 12, borderWidth: 1, borderColor: PALETTE.panel, textAlignVertical: 'top' },

  // ---------- plugins screen ----------
  pluginHeaderBanner: { backgroundColor: PALETTE.panel, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: PALETTE.panel, marginBottom: 16 },
  pluginBannerTitle: { color: PALETTE.text, fontSize: 16, fontWeight: '800', marginBottom: 4 },
  pluginBannerSub: { color: PALETTE.muted, fontSize: 13, lineHeight: 18, marginBottom: 12 },
  activePillBadge: { alignSelf: 'flex-start', backgroundColor: PALETTE.canvas, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: PALETTE.panel },
  activePillText: { color: PALETTE.accent, fontSize: 11, fontWeight: '700' },
  pluginCard: { backgroundColor: PALETTE.panel, borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: PALETTE.panel },
  pluginCardConnected: { borderColor: PALETTE.panel, backgroundColor: PALETTE.canvas },
  pluginCardTop: { flexDirection: 'row', alignItems: 'center' },
  pluginIconTile: { width: 46, height: 46, borderRadius: 14, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.panel, justifyContent: 'center', alignItems: 'center' },
  pluginIcon: { fontSize: 22 },
  pluginName: { color: PALETTE.text, fontSize: 16, fontWeight: '700' },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  pluginDesc: { color: PALETTE.muted, fontSize: 12, lineHeight: 16, marginTop: 2 },
  pluginToggleBtn: { backgroundColor: PALETTE.panel, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: PALETTE.panel },
  pluginToggleBtnActive: { backgroundColor: PALETTE.accent, borderColor: PALETTE.accent },
  pluginToggleTxt: { color: PALETTE.muted, fontSize: 11, fontWeight: '800' },
  pluginToggleTxtActive: { color: PALETTE.canvas },
  pluginConfigBox: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: PALETTE.panel },
  pluginInputLabel: { color: PALETTE.muted, fontSize: 11, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.8 },
  pluginLinkBtn: { paddingVertical: 4 },
  pluginLinkTxt: { color: PALETTE.accent, fontSize: 13, fontWeight: '600' },

  // ---------- generic modal ----------
  modalBackdrop: { flex: 1, backgroundColor: PALETTE.scrim, justifyContent: 'center', alignItems: 'center', padding: 24 },
  noticeCard: { backgroundColor: PALETTE.canvas, width: '100%', maxWidth: 430, borderRadius: 22, padding: 22, borderWidth: 1, borderColor: PALETTE.panel },
  noticeHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  noticeHeaderOrb: { width: 36, height: 36, borderRadius: 12, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.muted, justifyContent: 'center', alignItems: 'center' },
  noticeHeaderGlyph: { color: PALETTE.accent, fontSize: 16, fontWeight: '700' },
  noticeHeader: { color: PALETTE.text, fontSize: 19, fontWeight: '800', flex: 1 },
  noticeBody: { color: PALETTE.text, fontSize: 14, lineHeight: 20, marginBottom: 18 },
  infoRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  infoIconTile: { width: 34, height: 34, borderRadius: 11, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.panel, justifyContent: 'center', alignItems: 'center' },
  infoIconGlyph: { fontSize: 15 },
  infoItemTitle: { color: PALETTE.text, fontSize: 13, fontWeight: '700', marginBottom: 3 },
  infoItemBody: { color: PALETTE.muted, fontSize: 12, lineHeight: 18 },
  noticeBtnPrimary: { backgroundColor: PALETTE.accent, paddingVertical: 13, borderRadius: 13, alignItems: 'center', marginBottom: 10 },
  noticeBtnPrimaryText: { color: PALETTE.canvas, fontSize: 15, fontWeight: '800' },
  noticeBtnSecondary: { backgroundColor: PALETTE.panel, paddingVertical: 13, borderRadius: 13, alignItems: 'center', borderWidth: 1, borderColor: PALETTE.panel, marginBottom: 14 },
  noticeBtnSecondaryText: { color: PALETTE.accent, fontSize: 14, fontWeight: '700' },
  checkboxContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  checkboxBox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: PALETTE.muted, marginRight: 10, justifyContent: 'center', alignItems: 'center' },
  checkboxChecked: { backgroundColor: PALETTE.accent, borderColor: PALETTE.accent },
  checkboxCheck: { color: PALETTE.canvas, fontSize: 13, fontWeight: '800' },
  checkboxLabel: { color: PALETTE.muted, fontSize: 13 },
  noticeDismiss: { alignItems: 'center', paddingVertical: 6 },
  noticeDismissText: { color: PALETTE.muted, fontSize: 13, fontWeight: '600' },

  // ---------- chat canvas & welcome ----------
  chatScrollContent: { paddingHorizontal: 24, paddingVertical: 24, paddingBottom: 30 },
  emptyChat: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', width: '100%', paddingHorizontal: 12, paddingVertical: 24 },
  emptyChatNarrow: { justifyContent: 'flex-start', paddingVertical: 10 },
  heroLayout: { width: '100%', maxWidth: 1080, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 56 },
  heroLayoutNarrow: { flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: 0 },
  heroCopy: { width: '42%', minWidth: 0, alignItems: 'flex-start' },
  heroCopyNarrow: { width: '100%', alignItems: 'center' },
  heroActions: { flex: 1, maxWidth: 680, minWidth: 0 },
  heroActionsNarrow: { flex: 0, width: '100%' },
  heroEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 18 },
  heroEyebrowNarrow: { marginBottom: 10 },
  heroEyebrowRule: { width: 22, height: 2, borderRadius: 1, backgroundColor: PALETTE.accent },
  heroEyebrowText: { color: PALETTE.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.4, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  heroBrand: { color: PALETTE.text, fontSize: 48, fontWeight: '800', letterSpacing: -2.2, lineHeight: 54, marginBottom: 12, textAlign: 'left', maxWidth: 450 },
  heroBrandNarrow: { fontSize: 29, letterSpacing: -1.05, lineHeight: 32, marginBottom: 6, textAlign: 'center' },
  emptyChatText: { color: PALETTE.muted, fontSize: 16, lineHeight: 24, fontWeight: '400', marginBottom: 22, textAlign: 'left', maxWidth: 410 },
  emptyChatTextNarrow: { fontSize: 13, lineHeight: 19, marginBottom: 6, textAlign: 'center' },
  heroStatusRow: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', flexWrap: 'wrap', gap: 7, marginBottom: 0, paddingHorizontal: 11, paddingVertical: 7, backgroundColor: PALETTE.panel, borderRadius: 18, borderWidth: 1, borderColor: PALETTE.outline },
  heroStatusRowNarrow: { alignSelf: 'center', justifyContent: 'center', marginBottom: 10, paddingVertical: 5 },
  heroStatusDot: { width: 7, height: 7, borderRadius: 4 },
  heroStatusText: { color: PALETTE.muted, fontSize: 11, fontWeight: '500' },
  heroStatusDivider: { color: PALETTE.muted, fontSize: 12 },
  heroStatusAction: { color: PALETTE.accent, fontSize: 11, fontWeight: '700' },
  starterSection: { width: '100%', maxWidth: 720 },
  starterSectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, marginBottom: 11, paddingHorizontal: 2 },
  starterSectionHeadingNarrow: { marginBottom: 4 },
  starterSectionTitle: { color: PALETTE.text, fontSize: 13, fontWeight: '700' },
  starterSectionHint: { color: PALETTE.muted, fontSize: 11 },
  starterGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, width: '100%' },
  starterCard: { backgroundColor: PALETTE.panel, paddingHorizontal: 16, paddingVertical: 15, borderRadius: 16, borderWidth: 1, borderColor: PALETTE.outline, width: '48%', minWidth: 0, minHeight: 106, maxWidth: 360, flexGrow: 1 },
  starterCardNarrow: { paddingVertical: 6 },
  starterCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  starterCardTopNarrow: { marginBottom: 5 },
  starterIcon: { color: PALETTE.canvas, backgroundColor: PALETTE.accent, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 7, overflow: 'hidden', fontSize: 12, fontWeight: '800', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  starterCardArrow: { color: PALETTE.muted, fontSize: 14 },
  starterTitle: { color: PALETTE.text, fontSize: 14, fontWeight: '700', marginBottom: 4 },
  starterSub: { color: PALETTE.muted, fontSize: 12, lineHeight: 17 },
  surpriseButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.outline, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, marginTop: 14 },
  surpriseDice: { color: PALETTE.accent, fontSize: 16 },
  surpriseButtonText: { color: PALETTE.text, fontSize: 12, fontWeight: '600' },
  heroFooterLinks: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 10 },
  footerLinkBtn: { paddingVertical: 5, paddingHorizontal: 4 },
  footerLinkText: { color: PALETTE.muted, fontSize: 11, fontWeight: '500' },
  footerDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: PALETTE.muted },

  // ---------- live agent activity ----------
  agentActivityCard: { alignSelf: 'flex-start', width: '100%', maxWidth: 430, backgroundColor: PALETTE.canvas, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 14, borderWidth: 1, borderColor: PALETTE.panel, marginVertical: 9 },
  agentActivityHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 12 },
  agentOrbWrap: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  agentOrbGlow: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: PALETTE.muted },
  agentOrbRing: { position: 'absolute', width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: PALETTE.muted, backgroundColor: PALETTE.panel },
  agentOrbOrbit: { position: 'absolute', width: 28, height: 28, alignItems: 'center', justifyContent: 'flex-start' },
  agentOrbCore: { width: 8, height: 8, borderRadius: 4, backgroundColor: PALETTE.text },
  agentOrbSatellite: { position: 'absolute', top: 0, width: 5, height: 5, borderRadius: 3, backgroundColor: PALETTE.accent, borderWidth: 1, borderColor: PALETTE.canvas },
  agentActivityHeaderText: { flex: 1 },
  agentActivityTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  agentActivityLabel: { color: PALETTE.text, fontSize: 12, fontWeight: '600' },
  agentActivityTime: { color: PALETTE.muted, fontSize: 10, fontWeight: '500', fontVariant: ['tabular-nums'] },
  agentActivityStatus: { color: PALETTE.text, fontSize: 12, fontWeight: '600', lineHeight: 18, marginBottom: 7 },
  agentTaskLabel: { color: PALETTE.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 3 },
  agentTaskText: { color: PALETTE.muted, fontSize: 12, fontWeight: '400', lineHeight: 17 },
  agentStreamStatus: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8, paddingVertical: 5 },
  agentStreamText: { color: PALETTE.muted, fontSize: 11, fontWeight: '600' },

  // ---------- messages ----------
  userMsgWrap: { alignSelf: 'flex-end', alignItems: 'flex-end', marginVertical: 8, maxWidth: '88%', width: '88%' },
  userMsg: { backgroundColor: PALETTE.panel, padding: 15, borderRadius: 20, borderBottomRightRadius: 6, borderWidth: 1, borderColor: PALETTE.panel, maxWidth: '100%', overflow: 'hidden' },
  userMsgText: { color: PALETTE.text, fontSize: 15, lineHeight: 23, flexShrink: 1, ...(Platform.OS === 'web' ? { overflowWrap: 'anywhere', wordBreak: 'break-word' } : {}) },
  expandBtn: { marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: PALETTE.panel },
  expandBtnText: { color: PALETTE.accent, fontSize: 12, fontWeight: '700' },
  editingBubble: { borderColor: PALETTE.accent, backgroundColor: PALETTE.panel },
  editTrigger: { paddingTop: 5, paddingHorizontal: 6 },
  editTriggerText: { color: PALETTE.muted, fontSize: 12, fontWeight: '600' },
  editingBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: PALETTE.panel, paddingHorizontal: 18, paddingVertical: 8, borderTopWidth: 1, borderTopColor: PALETTE.panel },
  editingBannerText: { color: PALETTE.accent, fontSize: 12, fontWeight: '600' },
  editingCancelText: { color: PALETTE.text, fontSize: 12, fontWeight: '700' },
  aiMsg: { alignSelf: 'stretch', flexDirection: 'row', marginVertical: 10 },
  aiAvatarColumn: { width: 30, alignItems: 'center', paddingTop: 1 },
  aiAvatar: { width: 26, height: 26, borderRadius: 9, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.muted, justifyContent: 'center', alignItems: 'center' },
  aiAvatarGlyph: { color: PALETTE.text, fontSize: 12, fontWeight: '700' },
  aiMsgBody: { flex: 1, minWidth: 0, paddingHorizontal: 4 },
  msgText: { color: PALETTE.text, fontSize: 15.5, lineHeight: 25 },
  mdHeading: { color: PALETTE.text, fontSize: 18, fontWeight: '800', marginTop: 8, marginBottom: 4, letterSpacing: -0.2 },
  mdDivider: { height: 1, backgroundColor: PALETTE.panel, marginVertical: 12 },
  msgImageThumb: { width: 90, height: 90, borderRadius: 12, marginRight: 8, backgroundColor: PALETTE.canvas },
  msgActions: { flexDirection: 'row', gap: 14, marginTop: 10 },
  msgActionBtn: { paddingVertical: 2 },
  msgActionTxt: { color: PALETTE.muted, fontSize: 12, fontWeight: '700' },
  sourcesWrap: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: PALETTE.panel },
  sourcesLabel: { color: PALETTE.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 8 },
  sourcePill: { backgroundColor: PALETTE.panel, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: PALETTE.panel, maxWidth: 190 },
  sourcePillText: { color: PALETTE.accent, fontSize: 12, fontWeight: '600' },

  // ---------- file & code cards ----------
  fileCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: PALETTE.panel, borderRadius: 16, padding: 12, marginVertical: 10, borderWidth: 1, borderColor: PALETTE.panel, borderLeftWidth: 4 },
  fileExtBadge: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  fileExtText: { fontSize: 11, fontWeight: '900', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  fileCardName: { color: PALETTE.text, fontSize: 15, fontWeight: '700', marginBottom: 2 },
  fileCardMeta: { color: PALETTE.muted, fontSize: 11, fontWeight: '500' },
  fileDlCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: PALETTE.panel, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: PALETTE.panel },
  fileDlIcon: { color: PALETTE.text, fontSize: 15, fontWeight: 'bold' },
  codeContainer: { backgroundColor: PALETTE.canvas, borderRadius: 16, borderWidth: 1, borderColor: PALETTE.panel, marginVertical: 10, overflow: 'hidden' },
  codeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, backgroundColor: PALETTE.canvas, borderBottomWidth: 1, borderBottomColor: PALETTE.panel },
  codeLang: { color: PALETTE.muted, fontSize: 11, fontWeight: '800', flex: 1, marginRight: 8, letterSpacing: 0.6 },
  copyBtn: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 8, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.panel },
  saveBtnText: { color: PALETTE.accent, fontSize: 12, fontWeight: '700' },
  copyBtnText: { color: PALETTE.text, fontSize: 12, fontWeight: '600' },
  codeScroll: { padding: 14 },
  codeText: { color: PALETTE.text, fontSize: 13.5, lineHeight: 21, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },

  // ---------- preview modal ----------
  previewModalRoot: { flex: 1, backgroundColor: PALETTE.canvas, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  previewModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderBottomWidth: 1, borderBottomColor: PALETTE.panel, backgroundColor: PALETTE.canvas },
  previewCloseBtn: { width: 34, height: 34, borderRadius: 12, backgroundColor: PALETTE.panel, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: PALETTE.panel, marginRight: 10 },
  previewCloseTxt: { color: PALETTE.text, fontSize: 14, fontWeight: 'bold' },
  previewFileTitle: { flex: 1, color: PALETTE.text, fontSize: 14, fontWeight: '700', marginRight: 10 },
  previewActionBtn: { backgroundColor: PALETTE.panel, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: PALETTE.panel },
  previewActionTxt: { color: PALETTE.text, fontSize: 12, fontWeight: '700' },
  previewActionPrimary: { backgroundColor: PALETTE.accent, borderWidth: 1, borderColor: PALETTE.accent },
  previewActionPrimaryTxt: { color: PALETTE.canvas, fontSize: 12, fontWeight: '800' },
  previewTabBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: PALETTE.canvas, borderBottomWidth: 1, borderBottomColor: PALETTE.panel },
  previewTabPill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.panel },
  previewTabActive: { backgroundColor: PALETTE.accent, borderColor: PALETTE.accent },
  previewTabTxt: { color: PALETTE.text, fontSize: 12, fontWeight: '700' },
  codeLineRow: { flexDirection: 'row', alignItems: 'flex-start' },
  lineNum: { width: 34, color: PALETTE.muted, fontSize: 12, lineHeight: 21, textAlign: 'right', paddingRight: 10, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },

  // ---------- composer ----------
  mediaNoticeText: { color: PALETTE.muted, fontSize: 12, paddingHorizontal: 20, paddingVertical: 6 },
  previewBar: { maxHeight: 78, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: PALETTE.canvas, borderTopWidth: 1, borderTopColor: PALETTE.panel },
  previewCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: PALETTE.panel, borderRadius: 12, padding: 6, marginRight: 10, borderWidth: 1, borderColor: PALETTE.panel },
  previewThumb: { width: 46, height: 46, borderRadius: 10, marginRight: 8, backgroundColor: PALETTE.canvas },
  previewLabel: { color: PALETTE.text, fontSize: 12, fontWeight: '600', marginRight: 8 },
  removeAttBtn: { padding: 4 },
  removeAttText: { color: PALETTE.muted, fontSize: 14, fontWeight: 'bold' },
  inputOuter: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8, backgroundColor: PALETTE.canvas },
  agentModeToolbar: { width: '100%', maxWidth: 980, alignSelf: 'center', paddingHorizontal: 4, paddingTop: 8, paddingBottom: 10 },
  agentModeHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 },
  agentModeLabel: { color: PALETTE.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  agentModeHint: { color: PALETTE.muted, fontSize: 10, fontWeight: '500', flexShrink: 1, marginLeft: 8, textAlign: 'right' },
  agentModeChoices: { flexDirection: 'row', gap: 8 },
  agentModeChip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 36, borderRadius: 12, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.outline, paddingHorizontal: 10 },
  agentModeChipOn: { backgroundColor: PALETTE.accent, borderColor: PALETTE.accent },
  agentModeChipIcon: { color: PALETTE.muted, fontSize: 12, fontWeight: '700' },
  agentModeChipIconOn: { color: PALETTE.canvas },
  agentModeChipText: { color: PALETTE.muted, fontSize: 12, fontWeight: '500' },
  agentModeChipTextOn: { color: PALETTE.canvas, fontWeight: '700' },
  inputContainer: { width: '100%', maxWidth: 980, alignSelf: 'center', flexDirection: 'column', alignItems: 'stretch', paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.outline, borderRadius: 18 },
  inputContainerNarrow: { paddingHorizontal: 10, paddingTop: 9, paddingBottom: 9 },
  composerActionRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, marginBottom: 10 },
  composerActionButton: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 10, backgroundColor: PALETTE.canvas, borderWidth: 1, borderColor: PALETTE.outline },
  composerActionButtonOn: { backgroundColor: PALETTE.accent, borderColor: PALETTE.accent },
  composerActionIcon: { color: PALETTE.accent, fontSize: 13, fontWeight: '700' },
  composerActionText: { color: PALETTE.muted, fontSize: 11, fontWeight: '600' },
  composerActionCount: { minWidth: 17, height: 17, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: PALETTE.panel },
  composerActionCountText: { color: PALETTE.accent, fontSize: 10, fontWeight: '700' },
  attachmentCountText: { color: PALETTE.muted, fontSize: 10, fontWeight: '500', marginLeft: 'auto', paddingHorizontal: 4 },
  composerInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, backgroundColor: PALETTE.canvas, color: PALETTE.text, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, fontSize: 15, borderWidth: 1, borderColor: PALETTE.outline, minWidth: 0, flexShrink: 1 },
  inputNarrow: { paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, borderRadius: 12 },
  sendBtn: { marginLeft: 4, backgroundColor: PALETTE.accent, width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  sendBtnNarrow: { marginLeft: 2, width: 40, height: 40, borderRadius: 12 },
  sendBtnIdle: { backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.outline },
  sendBtnStop: { backgroundColor: PALETTE.panel, borderWidth: 1, borderColor: PALETTE.outline },
  sendBtnEdit: { backgroundColor: PALETTE.accent },
  sendTxt: { fontSize: 22, fontWeight: '800', color: PALETTE.canvas },
  sendTxtStop: { color: PALETTE.muted, fontSize: 14, fontWeight: '800' }
});

// ===== components/RichText =====
const renderFormattedInline = (str, baseStyle) => {
  return str.split(/(\*\*.*?\*\*)/g).map((s, i) => {
    if (s.startsWith('**') && s.endsWith('**') && s.length > 4) {
      return <Text key={i} style={[baseStyle, { fontWeight: '700', color: PALETTE.text }]}>{s.slice(2, -2)}</Text>;
    }
    const pieces = s.replace(/\*\*/g, '').split(/(https?:\/\/[^\s<>"'`]+)/g);
    return (
      <Text key={i} style={baseStyle}>
        {pieces.map((piece, j) => {
          if (j % 2 === 0) return piece;
          const url = piece.replace(/[),.;:!?\]]+$/, '');
          return (
            <React.Fragment key={j}>
              <Text style={{ color: PALETTE.accent, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(url)}>{url}</Text>
              {piece.slice(url.length)}
            </React.Fragment>
          );
        })}
      </Text>
    );
  });
};

const renderRichText = (block) => {
  return block.split('\n').map((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return <View key={idx} style={{ height: 8 }} />;
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return <View key={idx} style={styles.mdDivider} />;
    const headingMatch = trimmed.match(/^#{1,6}\s+(.*)$/);
    if (headingMatch) return <Text key={idx} style={styles.mdHeading}>{headingMatch[1].replace(/\*\*/g, '')}</Text>;
    const bulletLine = trimmed.replace(/^[-*]\s+/, '• ');
    return <Text key={idx} style={styles.msgText}>{renderFormattedInline(bulletLine, styles.msgText)}</Text>;
  });
};

// ===== components/EmptyHero =====
const EmptyHero = ({ onSelectPrompt, onOpenSettings, onOpenInfo, hasKey, demoCredits, isNarrow }) => {
  const fadeUp = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;
  const lastSurpriseIndex = useRef(-1);

  const dealSurprise = () => {
    const { index, prompt } = pickSurprisePrompt(Math.random, lastSurpriseIndex.current);
    lastSurpriseIndex.current = index;
    onSelectPrompt(prompt);
  };

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeUp, { toValue: 1, duration: 240, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 240, useNativeDriver: true })
    ]).start();
  }, []);

  return (
    <Animated.View style={[styles.emptyChat, isNarrow && styles.emptyChatNarrow, { opacity: fadeUp, transform: [{ translateY }] }]}>
      <View style={[styles.heroLayout, isNarrow && styles.heroLayoutNarrow]}>
        <View style={[styles.heroCopy, isNarrow && styles.heroCopyNarrow]}>
          <View style={[styles.heroEyebrow, isNarrow && styles.heroEyebrowNarrow]}>
            <View style={styles.heroEyebrowRule} />
            <Text style={styles.heroEyebrowText}>TESSARC / YOUR CREATIVE WORKSPACE</Text>
          </View>
          <Text style={[styles.heroBrand, isNarrow && styles.heroBrandNarrow]}>What are we making today?</Text>
          <Text style={[styles.emptyChatText, isNarrow && styles.emptyChatTextNarrow]}>Draft it, build it, or go looking for answers.</Text>
          <View style={[styles.heroStatusRow, isNarrow && styles.heroStatusRowNarrow]}>
            <View style={[styles.heroStatusDot, { backgroundColor: PALETTE.accent }]} />
            <Text style={styles.heroStatusText}>{hasKey ? 'Provider key connected on this device' : `Free demo · ${demoCredits} messages remaining`}</Text>
            {!hasKey && <Text style={styles.heroStatusDivider}>·</Text>}
            {!hasKey && (
              <TouchableOpacity onPress={onOpenSettings} activeOpacity={0.75} accessibilityLabel="Add a provider key in settings">
                <Text style={styles.heroStatusAction}>Add a key</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={[styles.heroActions, isNarrow && styles.heroActionsNarrow]}>
          <View style={styles.starterSection}>
            <View style={[styles.starterSectionHeading, isNarrow && styles.starterSectionHeadingNarrow]}>
              <Text style={styles.starterSectionTitle}>Start with a template</Text>
              <Text style={styles.starterSectionHint}>Choose one to edit before sending</Text>
            </View>
            <View style={styles.starterGrid}>
              {STARTER_PROMPTS.map((item, idx) => (
                <TouchableOpacity key={idx} style={[styles.starterCard, isNarrow && styles.starterCardNarrow]} onPress={() => onSelectPrompt(item)} activeOpacity={0.82} accessibilityLabel={`${item.title} starter prompt`}>
                  <View style={[styles.starterCardTop, isNarrow && styles.starterCardTopNarrow]}>
                    <Text style={styles.starterIcon}>{item.icon}</Text>
                    <Text style={styles.starterCardArrow}>↗</Text>
                  </View>
                  <Text style={styles.starterTitle}>{item.title}</Text>
                  <Text style={styles.starterSub}>{item.sub}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <TouchableOpacity onPress={dealSurprise} style={styles.surpriseButton} activeOpacity={0.78} accessibilityLabel="Suggest a random prompt">
            <Text style={styles.surpriseDice}>↻</Text>
            <Text style={styles.surpriseButtonText}>Suggest something unexpected</Text>
          </TouchableOpacity>
          <View style={styles.heroFooterLinks}>
            <TouchableOpacity onPress={onOpenInfo} style={styles.footerLinkBtn} accessibilityLabel="Privacy and formats info"><Text style={styles.footerLinkText}>Privacy & formats</Text></TouchableOpacity>
            <View style={styles.footerDot} />
            <TouchableOpacity onPress={() => Linking.openURL(GITHUB_URL)} style={styles.footerLinkBtn} accessibilityLabel="Open source on GitHub"><Text style={styles.footerLinkText}>Open source</Text></TouchableOpacity>
          </View>
        </View>
      </View>
    </Animated.View>
  );
};

// ===== components/ThinkingIndicator =====
const ThinkingOrb = ({ compact = false }) => {
  const rotation = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spinLoop = compact ? null : Animated.loop(Animated.timing(rotation, { toValue: 1, duration: 1700, useNativeDriver: true }));
    const pulseLoop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true })
    ]));
    spinLoop?.start();
    pulseLoop.start();
    return () => { spinLoop?.stop(); pulseLoop.stop(); };
  }, [compact, rotation, pulse]);

  if (compact) {
    return (
      <Animated.View style={{
        width: 7, height: 7, borderRadius: 4, backgroundColor: PALETTE.accent,
        opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.15] }) }]
      }} />
    );
  }

  const spin = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View style={styles.agentOrbWrap} accessibilityElementsHidden>
      <Animated.View style={[styles.agentOrbGlow, {
        opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.55] }),
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.2] }) }]
      }]} />
      <View style={styles.agentOrbRing} />
      <Animated.View style={[styles.agentOrbOrbit, { transform: [{ rotate: spin }] }]}>
        <View style={styles.agentOrbSatellite} />
      </Animated.View>
      <View style={styles.agentOrbCore} />
    </View>
  );
};

const ThinkingIndicator = ({ statusText, webActive, agentMode, taskText }) => {
  const startedAt = useRef(Date.now()).current;
  const [elapsed, setElapsed] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  const modeLabel = agentMode === 'build' ? 'Build' : (webActive ? 'Research' : 'Assistant');
  const steps = agentMode === 'build'
    ? ['Planning an implementation', 'Putting the solution together', 'Checking important details']
    : webActive
      ? ['Finding relevant sources', 'Comparing the available information', 'Preparing a sourced answer']
      : ['Understanding your request', 'Working through the details', 'Preparing a clear answer'];

  useEffect(() => {
    const timer = setInterval(() => setStepIndex(index => (index + 1) % steps.length), 2600);
    return () => clearInterval(timer);
  }, [steps.length]);

  const duration = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
  const providerActivity = statusText && !/running free demo|analyzing carefully|reasoning through your prompt|gemini .* thinking/i.test(statusText)
    ? statusText
    : null;
  const activity = providerActivity || steps[stepIndex];
  const task = taskText?.trim() || 'Reviewing the attached content';

  return (
    <View style={styles.agentActivityCard} accessibilityLiveRegion="polite">
      <View style={styles.agentActivityHeader}>
        <ThinkingOrb />
        <View style={styles.agentActivityHeaderText}>
          <View style={styles.agentActivityTopline}>
            <Text style={styles.agentActivityLabel}>{modeLabel} · working</Text>
            <Text style={styles.agentActivityTime}>{duration}</Text>
          </View>
        </View>
      </View>
      <Text style={styles.agentActivityStatus} accessibilityLiveRegion="polite">{activity}</Text>
      <Text style={styles.agentTaskLabel}>Your request</Text>
      <Text style={styles.agentTaskText} numberOfLines={2}>{task}</Text>
    </View>
  );
};

const LEGACY_PROJECT_KEY = '@tessarc_project_v1';
const CREDENTIAL_KEYS = ['@council_api_key_v1', '@council_gemini_key_v1', '@council_anthropic_key_v1', '@tessarc_tavily_key_v1', '@tessarc_plugins_v1'];
const LOCAL_DATA_KEYS = [...CREDENTIAL_KEYS, '@council_chats_v1', '@council_context_v1', '@council_hide_api_notice', '@tessarc_demo_credits_v1', LEGACY_PROJECT_KEY];

// ===== components/FileCard =====
const FileCard = ({ filename, content, onPreview }) => {
  const [saved, setSaved] = useState(false);
  const ext = (filename.split('.').pop() || 'FILE').toUpperCase().slice(0, 4);
  const isWeb = ext === 'HTML' || ext === 'HTM' || ext === 'SVG';
  const lines = content.split('\n').length;
  const kb = Math.max(0.1, (content.length / 1024)).toFixed(1);
  const tint = isWeb
    ? { bar: PALETTE.accent, bg: PALETTE.canvas, border: PALETTE.panel, text: PALETTE.accent }
    : { bar: PALETTE.accent, bg: PALETTE.panel, border: PALETTE.muted, text: PALETTE.accent };

  return (
    <TouchableOpacity style={[styles.fileCard, { borderLeftColor: tint.bar }]} onPress={onPreview} activeOpacity={0.8} accessibilityLabel={`Open ${filename}`}>
      <View style={[styles.fileExtBadge, { backgroundColor: tint.bg, borderColor: tint.border }]}>
        <Text style={[styles.fileExtText, { color: tint.text }]}>{ext}</Text>
      </View>
      <View style={{ flex: 1, marginRight: 12, minWidth: 0 }}>
        <Text style={styles.fileCardName} numberOfLines={1}>{filename}</Text>
        <Text style={styles.fileCardMeta}>{lines} lines • {kb} KB • tap to {isWeb ? 'preview & run' : 'view'}</Text>
      </View>
      <TouchableOpacity
        style={styles.fileDlCircle}
        onPress={(e) => { e?.stopPropagation?.(); downloadFile(filename, content); setSaved(true); setTimeout(() => setSaved(false), 1800); }}
        activeOpacity={0.7}
        accessibilityLabel={`Download ${filename}`}
      >
        <Text style={styles.fileDlIcon}>{saved ? '✓' : '↓'}</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
};

// ===== components/CodeBlock =====
const CodeBlock = ({ code, filename, language }) => {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <View style={styles.codeContainer}>
      <View style={styles.codeHeader}>
        <Text style={styles.codeLang} numberOfLines={1}>{language || 'code'}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TouchableOpacity onPress={() => { downloadFile(filename, code); setSaved(true); setTimeout(() => setSaved(false), 1800); }} style={styles.copyBtn} activeOpacity={0.7} accessibilityLabel="Save file">
            <Text style={styles.saveBtnText}>{saved ? 'Saved ✓' : 'Save 💾'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { if (typeof navigator !== 'undefined' && navigator?.clipboard) navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1800); }} style={styles.copyBtn} activeOpacity={0.7} accessibilityLabel="Copy code">
            <Text style={styles.copyBtnText}>{copied ? 'Copied ✓' : 'Copy'}</Text>
          </TouchableOpacity>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.codeScroll}>
        <Text style={styles.codeText}>{code}</Text>
      </ScrollView>
    </View>
  );
};

// ===== components/MessageItem =====
const MessageItem = memo(({ item, index, isEditing, showEditBtn, canRetry, onStartEdit, onRetry, onOpenPreview }) => {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const isUser = item.role === 'user';

  const copyMessage = () => {
    try {
      if (typeof navigator !== 'undefined' && navigator?.clipboard) navigator.clipboard.writeText(item.content || '');
    } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  if (isUser) {
    const raw = item.content || '';
    const lineCount = raw.split('\n').length;
    const isLong = lineCount > 10 || raw.length > 500;
    return (
      <View style={styles.userMsgWrap}>
        <View style={[styles.userMsg, isEditing && styles.editingBubble]}>
          {item.images?.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              {item.images.map((uri, idx) => <Image key={idx} source={{ uri }} style={styles.msgImageThumb} />)}
            </ScrollView>
          )}
          <Text style={styles.userMsgText} numberOfLines={isLong && !expanded ? 8 : undefined}>{raw}</Text>
          {isLong && (
            <TouchableOpacity onPress={() => setExpanded(!expanded)} style={styles.expandBtn} activeOpacity={0.7} accessibilityLabel="Show or collapse full message">
              <Text style={styles.expandBtnText}>{expanded ? 'Collapse ▲' : `Show all (${lineCount} lines) ▾`}</Text>
            </TouchableOpacity>
          )}
        </View>
        {showEditBtn && (
          <TouchableOpacity onPress={() => onStartEdit(index)} style={styles.editTrigger} activeOpacity={0.7} accessibilityLabel="Edit message">
            <Text style={styles.editTriggerText}>✎ Edit</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const mentionedFile = (item.content || '').match(/`?([a-z0-9_-]+\.(?:html?|lua|py|js|jsx|ts|css|json|csv|txt|md|sql|sh))`?/i)?.[1];
  const parts = (item.content || '').split(/(\[\[\[FILE:[\s\S]*?\]\]\][\s\S]*?\[\[\[\/FILE\]\]\]|```[\s\S]*?```)/g);
  return (
    <View style={styles.aiMsg}>
      <View style={styles.aiAvatarColumn}>
        <View style={styles.aiAvatar}><Text style={styles.aiAvatarGlyph}>✧</Text></View>
      </View>
      <View style={styles.aiMsgBody}>
        {parts.map((part, i) => {
          if (part.startsWith('[[[FILE:')) {
            const m = part.match(/^\[\[\[FILE:(.*?)\]\]\]([\s\S]*?)\[\[\[\/FILE\]\]\]$/);
            if (m) {
              const fname = m[1].trim() || mentionedFile || 'file.txt';
              let fcode = m[2].trim();
              if (fcode.startsWith('```')) {
                const nl = fcode.indexOf('\n');
                fcode = (nl !== -1 ? fcode.slice(nl + 1) : fcode.slice(3)).replace(/```$/, '').trim();
              }
              return <FileCard key={i} filename={fname} content={fcode} onPreview={() => onOpenPreview(fname, fcode)} />;
            }
          }
          if (part.startsWith('```') && part.endsWith('```')) {
            const firstBreak = part.indexOf('\n');
            let lang = 'txt', rawFile = null, code = '';
            if (firstBreak !== -1) {
              const [rawLang, parsedFile] = part.slice(3, firstBreak).trim().split(':');
              lang = (rawLang || 'txt').trim().toLowerCase();
              rawFile = parsedFile ? parsedFile.trim() : null;
              code = part.slice(firstBreak + 1, -3).trim();
            } else { code = part.slice(3, -3).trim(); }
            const filename = rawFile || mentionedFile || `tessarc-file.${EXT_MAP[lang] || 'txt'}`;
            if (item.asFile || rawFile) {
              return <FileCard key={i} filename={filename} content={code} onPreview={() => onOpenPreview(filename, code)} />;
            }
            return <CodeBlock key={i} code={code} filename={filename} language={lang} />;
          }
          return part.trim() ? <View key={i}>{renderRichText(part)}</View> : null;
        })}
        {item.sources?.length > 0 && (
          <View style={styles.sourcesWrap}>
            <Text style={styles.sourcesLabel}>VISITED SOURCES</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {item.sources.map((s, idx) => (
                <TouchableOpacity key={idx} style={styles.sourcePill} onPress={() => Linking.openURL(s.url)} activeOpacity={0.7} accessibilityLabel={`Open source ${s.domain}`}>
                  <Text style={styles.sourcePillText} numberOfLines={1}>{s.domain} ↗</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
        <View style={styles.msgActions}>
          <TouchableOpacity style={styles.msgActionBtn} onPress={copyMessage} activeOpacity={0.7} accessibilityLabel="Copy message">
            <Text style={styles.msgActionTxt}>{copied ? 'Copied ✓' : '⧉ Copy'}</Text>
          </TouchableOpacity>
          {canRetry && (
            <TouchableOpacity style={styles.msgActionBtn} onPress={() => onRetry(index - 1)} activeOpacity={0.7} accessibilityLabel="Retry last answer">
              <Text style={styles.msgActionTxt}>↻ Retry</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
});

// ===== screens/PluginsScreen =====
const PluginsScreen = ({ containerStyle, plugins, updatePlugin, onBack }) => {
  const activeCount = Object.values(plugins).filter(p => p.enabled && p.token).length;
  return (
    <SafeAreaView style={containerStyle}>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.canvas} />
      <View style={styles.subHeader}>
        <View style={styles.subHeaderInner}>
          <TouchableOpacity onPress={onBack} style={styles.backCircle} activeOpacity={0.7} accessibilityLabel="Back to chat">
            <Text style={styles.backGlyph}>←</Text>
          </TouchableOpacity>
          <Text style={styles.subHeaderTitle}>Plugins & Ecosystem</Text>
          <View style={{ width: 38 }} />
        </View>
      </View>
      <ScrollView style={styles.settingsContent} contentContainerStyle={styles.desktopCenter}>
        <View style={styles.pluginHeaderBanner}>
          <Text style={styles.pluginBannerTitle}>🔌 Connect External Services</Text>
          <Text style={styles.pluginBannerSub}>Connect developer platforms with your own tokens. Tokens use OS secure storage on iOS and Android, and browser storage on web. They are sent to the connected service when a plugin is used.</Text>
          <View style={styles.activePillBadge}>
            <Text style={styles.activePillText}>{activeCount} of {PLUGINS_CONFIG.length} plugins active</Text>
          </View>
        </View>

        {PLUGINS_CONFIG.map(plugin => {
          const data = plugins[plugin.id] || { enabled: false, token: '' };
          const isConnected = data.enabled && data.token.trim().length > 0;
          return (
            <View key={plugin.id} style={[styles.pluginCard, isConnected && styles.pluginCardConnected]}>
              <View style={styles.pluginCardTop}>
                <View style={styles.pluginIconTile}><Text style={styles.pluginIcon}>{plugin.icon}</Text></View>
                <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.pluginName}>{plugin.name}</Text>
                    <View style={[styles.statusDot, { backgroundColor: isConnected ? PALETTE.accent : PALETTE.panel }]} />
                  </View>
                  <Text style={styles.pluginDesc}>{plugin.desc}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.pluginToggleBtn, data.enabled && styles.pluginToggleBtnActive]}
                  onPress={() => updatePlugin(plugin.id, { enabled: !data.enabled })}
                  activeOpacity={0.7}
                  accessibilityLabel={`Toggle ${plugin.name} plugin`}
                >
                  <Text style={[styles.pluginToggleTxt, data.enabled && styles.pluginToggleTxtActive]}>
                    {data.enabled ? 'ON' : 'OFF'}
                  </Text>
                </TouchableOpacity>
              </View>

              {data.enabled && (
                <View style={styles.pluginConfigBox}>
                  <Text style={styles.pluginInputLabel}>{plugin.tokenLabel}</Text>
                  <TextInput
                    style={styles.keyInput}
                    value={data.token}
                    onChangeText={(t) => updatePlugin(plugin.id, { token: t })}
                    placeholder={plugin.tokenPlaceholder}
                    placeholderTextColor={PALETTE.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                  />
                  <TouchableOpacity style={styles.pluginLinkBtn} onPress={() => Linking.openURL(plugin.tokenUrl)} activeOpacity={0.7} accessibilityLabel={`Get ${plugin.name} token`}>
                    <Text style={styles.pluginLinkTxt}>Get {plugin.name} token ↗</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
        <View style={{ height: 60 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

// ===== screens/SettingsScreen =====
const SettingsScreen = ({
  containerStyle, onBack, showKeys, setShowKeys,
  geminiKey, handleGeminiKeyChange, apiKey, handleApiKeyChange,
  anthropicKey, handleAnthropicKeyChange, tavilyKey, handleTavilyKeyChange,
  userContext, handleContextChange, onClearCredentials, onClearLocalData
}) => {
  const confirmClear = (title, message, action) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`${title}\n\n${message}`)) action();
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: action }
    ]);
  };

  return (
    <SafeAreaView style={containerStyle}>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.canvas} />
      <View style={styles.subHeader}>
        <View style={styles.subHeaderInner}>
          <TouchableOpacity onPress={onBack} style={styles.backCircle} activeOpacity={0.7} accessibilityLabel="Back to chat">
            <Text style={styles.backGlyph}>←</Text>
          </TouchableOpacity>
          <Text style={styles.subHeaderTitle}>Settings</Text>
          <View style={{ width: 38 }} />
        </View>
      </View>
      <ScrollView style={styles.settingsContent} contentContainerStyle={styles.desktopCenter}>
        <View style={styles.privacyBanner}>
          <Text style={styles.privacyBannerTitle}>🔒 Local-First Privacy</Text>
          <Text style={styles.privacyBannerBody}>Chat history and settings are stored locally with AsyncStorage. Provider keys and plugin tokens use OS secure storage on iOS and Android; on web, credentials use browser storage and are not encrypted by Tessarc. With your own key, chat requests go directly to the selected provider. Demo messages pass through Tessarc's server to Google. Search, link reading, weather, and connected services may send data to third parties.</Text>
        </View>

        <TouchableOpacity style={styles.eyeToggle} onPress={() => setShowKeys(!showKeys)} activeOpacity={0.7} accessibilityLabel="Show or hide API keys">
          <Text style={styles.eyeToggleText}>{showKeys ? '🙈  Hide keys' : '👁  Show keys'}</Text>
        </TouchableOpacity>

        <View style={styles.settingsCard}>
          <View style={styles.badgeRow}>
            <Text style={styles.sectionLabel}>GOOGLE GEMINI API KEY</Text>
            <View style={styles.freeDayBadge}><Text style={styles.freeDayBadgeText}>FREE • GEMINI 4 HYDROGEN</Text></View>
          </View>
          <Text style={styles.helperText}>Paste your Google AI Studio key (starts with AIza or AQ.). Unlocks Gemini 4 Hydrogen & Gemini 3.5 Flash-Lite for free!</Text>
          <TextInput style={styles.keyInput} value={geminiKey} onChangeText={handleGeminiKeyChange} placeholder="AIza... or AQ..." placeholderTextColor={PALETTE.muted} autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKeys} />
          <TouchableOpacity style={styles.linkButton} onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} activeOpacity={0.7} accessibilityLabel="Get free Google Gemini key">
            <Text style={styles.linkButtonText}>Get Free Google Gemini Key ↗</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.settingsCard}>
          <View style={styles.badgeRow}>
            <Text style={styles.sectionLabel}>OPENROUTER API KEY</Text>
            <View style={styles.universalBadge}><Text style={styles.universalBadgeText}>UNIVERSAL</Text></View>
          </View>
          <Text style={styles.helperText}>Required for GPT, DeepSeek, Llama, Qwen, and OpenRouter free models.</Text>
          <TextInput style={styles.keyInput} value={apiKey} onChangeText={handleApiKeyChange} placeholder="sk-or-v1-..." placeholderTextColor={PALETTE.muted} autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKeys} />
          <TouchableOpacity style={styles.linkButton} onPress={() => Linking.openURL('https://openrouter.ai/keys')} activeOpacity={0.7} accessibilityLabel="Get OpenRouter key">
            <Text style={styles.linkButtonText}>Get OpenRouter Key ↗</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.settingsCard}>
          <View style={styles.badgeRow}>
            <Text style={styles.sectionLabel}>ANTHROPIC (CLAUDE) KEY</Text>
            <View style={styles.paidBadge}><Text style={styles.paidBadgeText}>PAID</Text></View>
          </View>
          <Text style={styles.helperText}>Direct native key for Claude models. Requires paid Anthropic credits.</Text>
          <TextInput style={styles.keyInput} value={anthropicKey} onChangeText={handleAnthropicKeyChange} placeholder="sk-ant-..." placeholderTextColor={PALETTE.muted} autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKeys} />
          <TouchableOpacity style={styles.linkButton} onPress={() => Linking.openURL('https://console.anthropic.com/settings/keys')} activeOpacity={0.7} accessibilityLabel="Get Anthropic console key">
            <Text style={styles.linkButtonText}>Get Anthropic Console Key ↗</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.settingsCard}>
          <View style={styles.badgeRow}>
            <Text style={styles.sectionLabel}>TAVILY AI SEARCH KEY</Text>
            <View style={styles.freeDayBadge}><Text style={styles.freeDayBadgeText}>OPTIONAL • 1,000 FREE/MO</Text></View>
          </View>
          <Text style={styles.helperText}>Tessarc already includes built-in zero-key live web search! Optionally add a free Tavily key (no card needed) for even faster deep research.</Text>
          <TextInput style={styles.keyInput} value={tavilyKey} onChangeText={handleTavilyKeyChange} placeholder="tvly-..." placeholderTextColor={PALETTE.muted} autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKeys} />
          <TouchableOpacity style={styles.linkButton} onPress={() => Linking.openURL('https://app.tavily.com/home')} activeOpacity={0.7} accessibilityLabel="Get optional free Tavily key">
            <Text style={styles.linkButtonText}>Get Optional Free Tavily Key ↗</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionLabel}>CUSTOM INSTRUCTIONS</Text>
          <Text style={styles.helperText}>Tell Tessarc how to behave — tone, language, level of detail. Applies to every reply.</Text>
          <TextInput style={styles.contextInput} value={userContext} onChangeText={handleContextChange} multiline placeholder="e.g., Explain things simply..." placeholderTextColor={PALETTE.muted} />
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionLabel}>LOCAL DATA & CREDENTIALS</Text>
          <Text style={styles.helperText}>Saved data lives in this app's local storage. Clear credentials separately, or delete all saved app data from this device.</Text>
          <TouchableOpacity style={styles.dangerButton} onPress={() => confirmClear('Clear saved credentials?', 'This removes provider, search, and plugin tokens from this device. Chat history will remain.', onClearCredentials)} activeOpacity={0.8} accessibilityLabel="Clear saved credentials">
            <Text style={styles.dangerButtonText}>Clear saved credentials</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.dangerButton, { marginTop: 10 }]} onPress={() => confirmClear('Delete all local data?', 'This permanently removes saved keys, chats, preferences, and leftover project data from older app versions on this device.', onClearLocalData)} activeOpacity={0.8} accessibilityLabel="Delete all local data">
            <Text style={styles.dangerButtonText}>Delete all local data</Text>
          </TouchableOpacity>
        </View>
        <View style={{ height: 60 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

// ===== App =====
export default function App() {
  const [currentScreen, setCurrentScreen] = useState('chat'); // 'chat' | 'settings' | 'plugins'
  const [showModels, setShowModels] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState('google');
  const [modelSearch, setModelSearch] = useState('');
  const [providers, setProviders] = useState(DEFAULT_PROVIDERS);
  const [allLiveModels, setAllLiveModels] = useState([]);
  const [isLiveSynced, setIsLiveSynced] = useState(false);
  const [modelCatalogStatus, setModelCatalogStatus] = useState('loading');
  const [isModalVisible, setIsModalVisible] = useState(false);

  const [apiKey, setApiKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [tavilyKey, setTavilyKey] = useState('');
  const [demoCredits, setDemoCredits] = useState(5);
  const [userContext, setUserContext] = useState('');

  const [plugins, setPlugins] = useState({
    github: { enabled: false, token: '' },
    vercel: { enabled: false, token: '' },
    supabase: { enabled: false, token: '' },
    figma: { enabled: false, token: '' }
  });

  const [savedChats, setSavedChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [editingIndex, setEditingIndex] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [thinkingStatus, setThinkingStatus] = useState('');
  const [webSearchOn, setWebSearchOn] = useState(false);
  const [agentMode, setAgentMode] = useState('auto');
  const [selectedModel, setSelectedModel] = useState(DEFAULT_PROVIDERS[0].models[0]);

  const [previewFile, setPreviewFile] = useState(null);
  const [previewTab, setPreviewTab] = useState('code');
  const [previewCopied, setPreviewCopied] = useState(false);

  const [attachments, setAttachments] = useState([]);
  const [mediaNotice, setMediaNotice] = useState('');
  const [showNoticeModal, setShowNoticeModal] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  const scrollRef = useRef(null);
  const mediaProcessingRef = useRef(false);
  const abortRef = useRef(null);
  const resetWatchdogRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);
  const runRef = useRef(0);            // id of the reply that is allowed to update the screen
  const latestRunByChat = useRef({});  // stops an old reply overwriting a newer one in the same chat
  const deletedChats = useRef(new Set());
  const streamAccumRef = useRef('');
  const lastUiFlushRef = useRef(0);
  const slideAnim = useRef(new Animated.Value(-350)).current;
  const sheetY = useRef(new Animated.Value(500)).current;
  const sheetFade = useRef(new Animated.Value(0)).current;
  const listFade = useRef(new Animated.Value(1)).current;

  const { width: windowWidth } = useWindowDimensions();
  const isNarrow = windowWidth < 520;
  const containerStyle = [
    styles.container,
    Platform.OS === 'web' && {
      // Let the document's dynamic viewport size drive the app shell. Using
      // window.innerHeight here can be shorter than 100dvh on mobile browsers,
      // leaving a large dead area below the composer when browser chrome shifts.
      flex: 1,
      minHeight: 0,
      overflow: 'hidden'
    }
  ];

  // Native apps may suspend JavaScript while backgrounded. Do not cancel active
  // generations on AppState changes; reset the idle watchdog when the app resumes.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      const wasBackgrounded = appStateRef.current === 'background' || appStateRef.current === 'inactive';
      appStateRef.current = nextState;
      if (wasBackgrounded && nextState === 'active') resetWatchdogRef.current?.();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = 'Tessarc — Multi-Model AI Workspace';
      if (!document.getElementById('tessarc-web-shell-style')) {
        const style = document.createElement('style');
        style.id = 'tessarc-web-shell-style';
        style.textContent = `:root { --tessarc-canvas: ${PALETTE.canvas}; --tessarc-surface: ${PALETTE.panel}; --tessarc-text: ${PALETTE.text}; --tessarc-muted: ${PALETTE.muted}; --tessarc-accent: ${PALETTE.accent}; } html, body, #root { height: 100%; min-height: 100%; margin: 0; overflow: hidden; } @supports (height: 100dvh) { html, body, #root { height: 100dvh; min-height: 100dvh; } } body { background: ${PALETTE.canvas}; overscroll-behavior: none; } * { box-sizing: border-box; } [role="button"]:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid ${PALETTE.accent}; outline-offset: 2px; }`;
        document.head.appendChild(style);
      }
    }
    (async () => {
      try {
        const credentials = await loadCredentials();
        const { apiKey: storedKey, geminiKey: storedGemini, anthropicKey: storedAnthropic, tavilyKey: storedTavily } = credentials;
        setApiKey(storedKey); setGeminiKey(storedGemini); setAnthropicKey(storedAnthropic); setTavilyKey(storedTavily);
        setPlugins(credentials.plugins);
        const storedChats = await AsyncStorage.getItem('@council_chats_v1');
        if (storedChats) {
          const { chats, recovered } = recoverInterruptedChats(JSON.parse(storedChats));
          setSavedChats(chats);
          if (recovered) AsyncStorage.setItem('@council_chats_v1', JSON.stringify(chats)).catch(() => {});
        }
        const storedContext = await AsyncStorage.getItem('@council_context_v1');
        if (storedContext) setUserContext(storedContext);

        const storedCredits = await AsyncStorage.getItem('@tessarc_demo_credits_v1');
        const parsedCredits = storedCredits !== null ? Number(storedCredits) : 5;
        if (storedCredits !== null) setDemoCredits(parsedCredits);

        const hideNotice = await AsyncStorage.getItem('@council_hide_api_notice');
        if (hideNotice === 'true') setDontShowAgain(true);
        else if (!storedKey && !storedGemini && !storedAnthropic && parsedCredits <= 0) {
          setShowNoticeModal(true);
        }
      } catch (err) {}
    })();

    fetch('https://openrouter.ai/api/v1/models')
      .then((response) => {
        if (!response.ok) throw new Error(`Model catalog request failed (${response.status}).`);
        return response.json();
      })
      .then((json) => {
        const formatted = normalizeOpenRouterCatalog(json?.data);
        if (!formatted.length) throw new Error('Model catalog returned no usable models.');
        const pinnedGoogle = [
          { id: 'google/gemini-4-hydrogen', name: 'Gemini 4 Hydrogen (Free • Smartest)', isVision: true, free: true },
          { id: 'google/gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite (500/Day Free)', isVision: true, free: true },
          { id: 'google/gemini-3.8-flash', name: 'Gemini 3.8 Flash (Deep Think)', isVision: true, free: true },
          { id: 'google/gemini-3.6-flash', name: 'Gemini 3.6 Flash (Free)', isVision: true, free: true }
        ];
        const liveProviders = buildLiveProviders(formatted, pinnedGoogle);
        setAllLiveModels(formatted);
        setProviders(liveProviders);
        setIsLiveSynced(true);
        setModelCatalogStatus('ready');
      })
      .catch(() => setModelCatalogStatus('error'));
  }, []);


  // --- v3 interface polish: web-only global CSS (scrollbars, selection, tap highlight, cursor) ---
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const STYLE_ID = 'tessarc-web-polish';
    if (document.getElementById(STYLE_ID)) return;
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = [
      `html, body { background: ${PALETTE.canvas}; overscroll-behavior: none; }`,
      '* { -webkit-tap-highlight-color: transparent; }',
      `::selection { background: ${PALETTE.accent}33; }`,
      '::-webkit-scrollbar { width: 10px; height: 10px; }',
      '::-webkit-scrollbar-track { background: transparent; }',
      `::-webkit-scrollbar-thumb { background: ${PALETTE.muted}55; border-radius: 8px; border: 2px solid ${PALETTE.canvas}; }`,
      `::-webkit-scrollbar-thumb:hover { background: ${PALETTE.muted}; }`,
      'button, [role="button"] { cursor: pointer; }',
      'input, textarea { outline: none; }'
    ].join('\n');
    document.head.appendChild(el);
  }, []);

  // Toggle for masked API key fields on the Settings screen
  const [showKeys, setShowKeys] = useState(false);

  const handleApiKeyChange = async (key) => { setApiKey(key); try { await saveCredential('apiKey', key); } catch (e) {} };
  const handleGeminiKeyChange = async (key) => { setGeminiKey(key); try { await saveCredential('geminiKey', key); } catch (e) {} };
  const handleAnthropicKeyChange = async (key) => { setAnthropicKey(key); try { await saveCredential('anthropicKey', key); } catch (e) {} };
  const handleTavilyKeyChange = async (key) => { setTavilyKey(key); try { await saveCredential('tavilyKey', key); } catch (e) {} };
  const handleContextChange = async (text) => { setUserContext(text); try { await AsyncStorage.setItem('@council_context_v1', text); } catch (e) {} };

  const clearSavedCredentials = async () => {
    try {
      await clearCredentials();
      setApiKey(''); setGeminiKey(''); setAnthropicKey(''); setTavilyKey('');
      setPlugins(Object.fromEntries(PLUGINS_CONFIG.map(plugin => [plugin.id, { enabled: false, token: '' }])));
    } catch {
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert('Could not clear saved credentials. Please try again.');
      else Alert.alert('Unable to clear credentials', 'Please try again.');
    }
  };

  const clearAllLocalData = async () => {
    Object.keys(latestRunByChat.current).forEach(id => deletedChats.current.add(id));
    if (activeChatId) deletedChats.current.add(activeChatId);
    runRef.current += 1;
    abortRef.current?.abort();
    try {
      await clearCredentials();
      await AsyncStorage.multiRemove(LOCAL_DATA_KEYS.filter(key => !CREDENTIAL_KEYS.includes(key)));
      setApiKey(''); setGeminiKey(''); setAnthropicKey(''); setTavilyKey('');
      setPlugins(Object.fromEntries(PLUGINS_CONFIG.map(plugin => [plugin.id, { enabled: false, token: '' }])));
      setSavedChats([]); setActiveChatId(null); setMessages([]); setInputText('');
      setUserContext(''); setDemoCredits(5); setDontShowAgain(false);
      setIsLoading(false); setStreamingText(''); setThinkingStatus('');
    } catch {
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert('Could not delete all local data. Please try again.');
      else Alert.alert('Unable to delete local data', 'Please try again.');
    }
  };

  const toggleDontShowAgain = async () => {
    const next = !dontShowAgain;
    setDontShowAgain(next);
    try { await AsyncStorage.setItem('@council_hide_api_notice', next ? 'true' : 'false'); } catch (e) {}
  };

  const updatePlugin = async (id, patch) => {
    setPlugins(prev => {
      const next = { ...prev, [id]: { ...(prev[id] || {}), ...patch } };
      savePlugins(next).catch(() => {});
      return next;
    });
  };

  const syncChatsWithStorage = async (list) => {
    setSavedChats(list);
    try { await AsyncStorage.setItem('@council_chats_v1', JSON.stringify(list)); } catch (e) {
      try { await AsyncStorage.setItem('@council_chats_v1', JSON.stringify(list.slice(0, 12))); } catch {}
    }
  };

  const openMenu = () => { setIsModalVisible(true); Animated.timing(slideAnim, { toValue: 0, duration: 280, useNativeDriver: true }).start(); };
  const closeMenu = () => { Animated.timing(slideAnim, { toValue: -350, duration: 220, useNativeDriver: true }).start(() => setIsModalVisible(false)); };

  const openModelSheet = () => {
    setModelSearch(''); setShowModels(true); sheetY.setValue(500); sheetFade.setValue(0);
    Animated.parallel([
      Animated.timing(sheetFade, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(sheetY, { toValue: 0, tension: 65, friction: 11, useNativeDriver: true })
    ]).start();
  };

  const closeModelSheet = () => {
    Animated.parallel([
      Animated.timing(sheetFade, { toValue: 0, duration: 160, useNativeDriver: true }),
      Animated.timing(sheetY, { toValue: 500, duration: 200, useNativeDriver: true })
    ]).start(() => setShowModels(false));
  };

  const switchCompanyTab = (id) => {
    setSelectedCompanyId(id); listFade.setValue(0.3);
    Animated.timing(listFade, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  };

  // Detach the in-flight reply before showing another chat. It can still save to its own chat.
  const cancelRun = () => {
    runRef.current += 1;
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = null;
    resetWatchdogRef.current = null;
    setIsLoading(false); setStreamingText(''); setThinkingStatus('');
  };

  const startNewChat = () => { cancelRun(); setActiveChatId(null); setMessages([]); setInputText(''); setAttachments([]); setEditingIndex(null); closeMenu(); };
  const selectChat = (chat) => {
    if (chat.id !== activeChatId) { cancelRun(); setActiveChatId(chat.id); setMessages(chat.messages); setAttachments([]); setEditingIndex(null); }
    closeMenu();
  };

  const deleteChat = async (id, e) => {
    e.stopPropagation();
    deletedChats.current.add(id);
    const updated = savedChats.filter(c => c.id !== id);
    if (activeChatId === id) { cancelRun(); setActiveChatId(null); setMessages([]); setEditingIndex(null); }
    await syncChatsWithStorage(updated);
  };

  const startEdit = (index) => {
    const target = messages[index];
    if (!target || target.role !== 'user') return;
    setEditingIndex(index); setInputText(target.content || '');
    setAttachments(target.images?.length ? target.images.map((uri, i) => ({ type: 'image', preview: uri, frames: [uri], label: `Media ${i + 1}` })) : []);
  };

  const cancelEdit = () => { setEditingIndex(null); setInputText(''); setAttachments([]); };
  const chooseAgentMode = (mode) => {
    setAgentMode(mode);
    if (mode === 'research') setWebSearchOn(true);
    else if (agentMode === 'research') setWebSearchOn(false);
  };

  const handleSelectStarter = (item) => {
    setInputText(item.prompt);
    if (item.agentMode) chooseAgentMode(item.agentMode);
    else if (item.web) chooseAgentMode('research');
  };

  const stopGeneration = () => {
    if (abortRef.current) abortRef.current.abort();
    setIsLoading(false);
    setThinkingStatus('');
  };

  const handlePickMedia = () => {
    setMediaNotice('');
    if (typeof document === 'undefined') { setMediaNotice('⚠️ Media attachments work on tessarc.vercel.app web.'); return; }
    if (mediaProcessingRef.current) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,video/*';
    input.multiple = true;
    input.onchange = async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;

      const available = Math.max(0, MAX_MEDIA_FILES - attachments.length);
      const selected = files.slice(0, available);
      const skippedCount = files.length - selected.length;
      if (!selected.length) {
        setMediaNotice(`⚠️ You can attach up to ${MAX_MEDIA_FILES} media files per message. Remove one to add more.`);
        return;
      }

      mediaProcessingRef.current = true;
      const prepared = [];
      const failures = [];
      try {
        for (let index = 0; index < selected.length; index += 1) {
          const file = selected[index];
          const name = file.name || `Media ${index + 1}`;
          try {
            if (file.type.startsWith('image/')) {
              setMediaNotice(`Preparing image ${index + 1} of ${selected.length}…`);
              const compressed = await compressImage(file);
              prepared.push({ type: 'image', preview: compressed, frames: [compressed], label: name });
            } else if (file.type.startsWith('video/')) {
              setMediaNotice(`Extracting video frames ${index + 1} of ${selected.length}…`);
              const { frames, duration } = await processVideo(file);
              prepared.push({ type: 'video', preview: frames[0], frames, label: `🎬 ${name} · ${duration}s` });
            } else {
              failures.push(`${name}: unsupported file type`);
            }
          } catch (error) {
            failures.push(`${name}: ${error.message}`);
          }
        }
      } finally {
        mediaProcessingRef.current = false;
      }

      if (prepared.length) setAttachments(prev => [...prev, ...prepared].slice(0, MAX_MEDIA_FILES));
      const notes = [];
      if (prepared.length) notes.push(`${prepared.length} attachment${prepared.length === 1 ? '' : 's'} ready.`);
      if (skippedCount) notes.push(`${skippedCount} skipped; max ${MAX_MEDIA_FILES} at a time.`);
      if (failures.length) notes.push(`Could not add: ${failures.slice(0, 2).join('; ')}${failures.length > 2 ? '; …' : ''}`);
      setMediaNotice(notes.join(' ') || '⚠️ No supported images or videos were selected.');
    };
    input.click();
  };

  const retryMessage = (index) => {
    const target = messages[index];
    if (!target || target.role !== 'user') return;
    sendMessage({ text: target.content || '', images: target.images || [], history: messages.slice(0, index) });
  };

  // `retry` is set when resending an earlier message; the input box is then left alone.
  const sendMessage = async (retry = null) => {
    if (isLoading || (!retry && !inputText.trim() && attachments.length === 0)) return;
    setMediaNotice('');
    const currentId = activeChatId || Date.now().toString();
    if (!activeChatId) setActiveChatId(currentId);

    const allFrames = retry ? retry.images : attachments.flatMap(a => a.frames);
    const hasVideo = !retry && attachments.some(a => a.type === 'video');
    const userText = retry ? retry.text : (inputText.trim() || (hasVideo ? 'What is happening in this video?' : 'Analyze this image.'));
    const userAskedForFile = /\b(create|make|put|give|save|export|send|build|write|in|into|as|download\w*|downland\w*)\b[\s\S]{0,25}\bfile\b/i.test(userText);
    const wantsLinks = userWantsLinks(userText);

    const newUserMsg = { role: 'user', content: userText, images: allFrames };
    const baseHistory = retry ? retry.history : (editingIndex !== null ? messages.slice(0, editingIndex) : messages);
    const chatHistory = [...baseHistory, newUserMsg];

    setMessages(chatHistory); setEditingIndex(null);
    if (!retry) { setInputText(''); setAttachments([]); }
    setStreamingText('');
    setThinkingStatus(''); setIsLoading(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 50);

    const runId = ++runRef.current;
    latestRunByChat.current[currentId] = runId;
    const isCurrent = () => runRef.current === runId;
    const showStatus = (text) => { if (isCurrent()) setThinkingStatus(text); };
    const showStream = (text) => { if (isCurrent()) setStreamingText(text); };
    const saveReply = (history) => {
      if (latestRunByChat.current[currentId] !== runId || deletedChats.current.has(currentId)) return;
      saveSessionToHistory(currentId, history);
    };

    const { isGeminiModel, isClaudeModel, useDirectGemini, useDirectClaude } = routeFor(selectedModel, { geminiKey, anthropicKey });
    const hasAnyKey = Boolean(apiKey.trim() || geminiKey.trim() || anthropicKey.trim());
    const isDemoMode = !hasAnyKey;

    if (isDemoMode && demoCredits <= 0) {
      setShowNoticeModal(true);
      setMessages([...chatHistory, {
        role: 'assistant',
        content: "⚡ You've used all 5 free demo messages! Go to Settings (☰ > ⚙ Settings) to paste a free Google Gemini key (`AIza...` or `AQ...`) for Gemini 4 Hydrogen & Flash-Lite."
      }]);
      return setIsLoading(false);
    }

    if (!isDemoMode && !useDirectGemini && !useDirectClaude && !apiKey.trim()) {
      const need = isGeminiModel ? 'a free Google Gemini key or an OpenRouter key'
        : isClaudeModel ? 'an Anthropic key (paid) or an OpenRouter key'
        : 'an OpenRouter key';
      setMessages([...chatHistory, { role: 'assistant', content: `⚠️ ${selectedModel.name} needs ${need}. Add it in Settings (☰ > ⚙ Settings).` }]);
      return setIsLoading(false);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    let timeoutId = setTimeout(() => controller.abort(), 95000);
    const resetWatchdog = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => controller.abort(), 95000);
    };
    resetWatchdogRef.current = resetWatchdog;

    // Persist an in-flight marker so the prompt and any partial answer survive
    // app suspension or process termination. The OS may still pause network work.
    saveReply([...chatHistory, { role: 'assistant', content: '', pending: true }]);

    // Each run keeps its own stream buffer so two replies can never mix.
    let streamText = '';
    let lastFlush = 0;
    let lastPersist = 0;
    const resetStream = () => { streamText = ''; lastFlush = 0; showStream(''); };
    const pushChunk = (chunk, force = false) => {
      if (chunk) streamText += chunk;
      // Hide internal tool tags from the UI while streaming — including partial tags
      // like "[[SEARCH:" that arrive chunk-by-chunk.
      let visible = streamText.replace(/\[\[(?:SEARCH|PLUGIN|WEATHER):[^\]]*\]\]/gi, '');
      visible = visible.replace(/^\s*\[\[(?:SEARCH|PLUGIN|WEATHER):[^\]]*$/i, '');
      visible = visible.trim();
      if (!visible) return;
      const nowMs = Date.now();
      if (force || nowMs - lastFlush > 70) {
        lastFlush = nowMs;
        showStream(visible);
      }
      if (nowMs - lastPersist > 1200) {
        lastPersist = nowMs;
        saveReply([...chatHistory, { role: 'assistant', content: visible, pending: true }]);
      }
    };

    const spendDemoCredit = () => {
      const newCredits = Math.max(0, demoCredits - 1);
      setDemoCredits(newCredits);
      AsyncStorage.setItem('@tessarc_demo_credits_v1', String(newCredits)).catch(() => {});
    };

    let urlSources = [];
    let urlContextText = '';
    const urlsInMsg = [...new Set((userText.match(/https?:\/\/[^\s<>"']+/gi) || []).slice(0, 2))];
    if (urlsInMsg.length > 0 && !userText.includes('import React')) {
      try {
        let firstDomain = 'link';
        try { firstDomain = new URL(urlsInMsg[0]).hostname.replace(/^www\./, ''); } catch {}
        showStatus(`🌐 Visiting ${firstDomain}...`);
        const pages = await Promise.all(urlsInMsg.map(u => fetchUrlContent(u, 6500)));
        const loaded = pages.filter(p => p.text);
        if (loaded.length > 0) {
          urlSources = loaded.map(p => ({ url: p.url, domain: p.domain, title: p.domain }));
          urlContextText = loaded.map(p => `[LIVE WEBPAGE CONTENT FROM ${p.url}]\n${p.text}\n[END WEBPAGE]`).join('\n\n');
          showStatus('✧ Reading webpage...');
        }
      } catch {}
    }

    const attemptFetch = createModelCaller({
      selectedModel, apiKey, geminiKey, anthropicKey, userContext, plugins, isDemoMode, wantsLinks, agentMode,
      chatHistory, allFrames, urlContextText, controller, resetWatchdog, resetStream, pushChunk,
      getStreamText: () => streamText, setThinkingStatus: showStatus, spendDemoCredit
    });

    try {
      let result;
      let usedSmartFallbackPlanner = false;

      // If user added a Tavily key or uses direct Claude with 🌐 ON, plan smart search immediately;
      // otherwise try native provider search first and seamlessly fall back to Smart Multi-Query Search on Free Tier!
      const shouldPlanDirectly = webSearchOn && !urlContextText && allFrames.length === 0 && (Boolean(tavilyKey.trim()) || (isClaudeModel && anthropicKey.trim()) || isDemoMode);

      if (shouldPlanDirectly) {
        usedSmartFallbackPlanner = true;
        showStatus('🌐 Planning smart sub-queries...');
        result = await attemptFetch(chatHistory, false, 'plan_search');
      } else {
        try {
          result = await attemptFetch(chatHistory, webSearchOn, 'auto');
        } catch (webErr) {
          const msg = (webErr?.message || '').toLowerCase();
          if (
            webErr.name !== 'AbortError' &&
            webSearchOn &&
            (msg.includes('402') || msg.includes('400') || msg.includes('403') || msg.includes('credit') || msg.includes('tool') || msg.includes('grounding') || msg.includes('search') || msg.includes('support'))
          ) {
            usedSmartFallbackPlanner = true;
            showStatus('🌐 Planning smart multi-query web search...');
            result = await attemptFetch(chatHistory, false, 'plan_search');
          } else {
            throw webErr;
          }
        }
      }

      let extraSources = [...urlSources];
      const isValidArg = (val) => val && val.trim().length > 1 && !/^(\.\.\.|cityname|query|\.\*\?)$/i.test(val.trim());

      // Parse tool tags (allows slight whitespace or single-line tags)
      const extractTag = (txt, regex) => (txt || '').trim().match(regex);

      let trimmedRaw = (result.raw || '').trim();
      const weatherMatch = extractTag(trimmedRaw, /^\[\[WEATHER:([^\]\n]+)\]\]$/i);
      const pluginMatch = extractTag(trimmedRaw, /^\[\[PLUGIN:([a-z]+):([^\]\n]*)\]\]$/i);
      // Anchor search tags to the full response so a final answer that happens to mention [[SEARCH:...]]
      // is not mistaken for a new search request (this was causing answers to disappear and re-search).
      let searchMatch = extractTag(trimmedRaw, /^\s*\[\[SEARCH:([^\]\n]+)\]\]\s*$/i);

      // Safety net: only force a direct smart search if the model returned nothing useful
      // (empty or extremely short). A real answer is kept as-is instead of being discarded
      // and re-searched — this was causing answers to vanish and re-search with every model.
      const strippedForCheck = (result.raw || '').replace(/\[\[(?:SEARCH|PLUGIN|WEATHER):[^\]]*\]\]/gi, '').trim();
      if (usedSmartFallbackPlanner && !searchMatch && !weatherMatch && !pluginMatch && !urlContextText && strippedForCheck.length < 20) {
        searchMatch = [null, userText.slice(0, 140)];
      }

      if (weatherMatch && isValidArg(weatherMatch[1])) {
        const city = weatherMatch[1].trim();
        showStream('');
        showStatus(`🌐 Checking Open-Meteo (${city})...`);
        const liveData = await fetchLiveWeather(city);
        extraSources = [...extraSources, ...liveData.sources];
        showStatus('✧ Synthesizing forecast...');
        result = await attemptFetch(
          [...chatHistory, { role: 'assistant', content: trimmedRaw }, { role: 'user', content: `[SYSTEM LIVE WEATHER]\n${liveData.text}\nAnswer naturally!` }],
          false,
          'final_only'
        );
      } else if (pluginMatch && isValidArg(pluginMatch[1])) {
        const provider = pluginMatch[1].trim();
        const action = (pluginMatch[2] || '').trim();
        showStream('');
        showStatus(`🔌 Querying ${provider.toUpperCase()} integration...`);
        const plugData = await executeDeveloperPlugin(provider, action, plugins);
        extraSources = [...extraSources, ...plugData.sources];
        showStatus(`✧ Analyzing ${provider} data...`);
        result = await attemptFetch(
          [...chatHistory, { role: 'assistant', content: trimmedRaw }, { role: 'user', content: `[CONNECTED PLUGIN DATA — ${provider.toUpperCase()}]\n${plugData.text}\nAnswer naturally and helpfully!` }],
          false,
          'final_only'
        );
      } else if (searchMatch && isValidArg(searchMatch[1])) {
        // Agentic Iterative Search Loop (Up to 2 Rounds: Search + Read -> Reflect -> Optional Refine -> Synthesize)
        let workingHistory = [...chatHistory];
        let activeQueryBlock = searchMatch[1].trim();

        for (let round = 0; round < 2; round++) {
          showStream('');
          const webData = await fetchSmartWebSearch(activeQueryBlock, tavilyKey, showStatus);
          extraSources = [...extraSources, ...webData.sources];

          workingHistory = [
            ...workingHistory,
            { role: 'assistant', content: `[[SEARCH:${activeQueryBlock}]]` },
            {
              role: 'user',
              content: `[LIVE WEB SEARCH RESULTS — ROUND ${round + 1}]\n${webData.text}\n\n${round === 0 && !isDemoMode ? 'If a crucial fact is missing or conflicting, reply ONLY with [[SEARCH:refined follow-up query]]. Otherwise write the complete answer now.' : 'Write the complete, accurate answer now using these sources.'}`
            }
          ];

          showStatus(round === 0 ? '🧠 Verifying & cross-checking sources...' : '✧ Synthesizing verified sources...');
          result = await attemptFetch(workingHistory, false, round === 0 && !isDemoMode ? 'allow_followup' : 'final_only');

          // Only continue to a refined search if the model returned a tag AND no real answer text.
          // If the model gave a real answer (even with a stray tag), keep the answer and stop.
          const stripped = (result.raw || '').replace(/\[\[(?:SEARCH|PLUGIN|WEATHER):[^\]]*\]\]/gi, '').trim();
          const nextSearch = extractTag(result.raw, /^\s*\[\[SEARCH:([^\]\n]+)\]\]\s*$/i);
          if (round === 0 && nextSearch && isValidArg(nextSearch[1]) && nextSearch[1].trim().toLowerCase() !== activeQueryBlock.toLowerCase() && stripped.length < 20) {
            activeQueryBlock = nextSearch[1].trim();
            continue;
          }
          break;
        }
      }

      const cleaned = cleanLinksAndExtractSources(result.raw, result.annotations, extraSources, { keepLinks: wantsLinks });
      const replyContent = cleaned.text || (cleaned.sources.length > 0 ? 'Here are the live sources I found:' : '⚠️ Model returned an empty response. Try tapping ✎ Edit or switch models.');
      const finalHistory = [...chatHistory, { role: 'assistant', content: replyContent, sources: cleaned.sources, asFile: userAskedForFile }];
      if (isCurrent()) setMessages(finalHistory);
      saveReply(finalHistory);
    } catch (e) {
      if (e.name === 'AbortError') {
        const partial = streamText.trim();
        const stoppedMsg = partial ? `${partial}\n\n[⏹ Stopped]` : '⏹ Stopped or timed out. Tap ↻ Retry to try again.';
        const stoppedHistory = [...chatHistory, { role: 'assistant', content: stoppedMsg }];
        if (isCurrent()) setMessages(stoppedHistory);
        // Keep interrupted runs with their original chat, including background cancellations.
        saveReply(stoppedHistory);
      } else {
        const tip = allFrames.length > 0 ? '\n\n💡 Tip: Ensure your selected model supports Vision (👁).' : '';
        const failedHistory = [...chatHistory, { role: 'assistant', content: `⚠️ Error: ${e.message}${tip}` }];
        if (isCurrent()) setMessages(failedHistory);
        saveReply(failedHistory);
      }
    } finally {
      clearTimeout(timeoutId);
      if (isCurrent()) {
        abortRef.current = null;
        resetWatchdogRef.current = null;
        setIsLoading(false); setThinkingStatus(''); setStreamingText('');
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
      }
    }
  };

  const saveSessionToHistory = (chatId, updatedMessages) => {
    setSavedChats(prev => {
      const list = [...prev];
      const firstUserMsg = updatedMessages.find(m => m.role === 'user');
      const autoTitle = firstUserMsg ? firstUserMsg.content.slice(0, 28) : 'Conversation';
      const index = list.findIndex(c => c.id === chatId);
      if (index >= 0) list[index] = { ...list[index], messages: updatedMessages };
      else list.unshift({ id: chatId, title: autoTitle, messages: updatedMessages });
      AsyncStorage.setItem('@council_chats_v1', JSON.stringify(list)).catch(() => {
        AsyncStorage.setItem('@council_chats_v1', JSON.stringify(list.slice(0, 12))).catch(() => {});
      });
      return list;
    });
  };

  const openFilePreview = (filename, content) => {
    const isWeb = /\.(html?|svg)$/i.test(filename);
    setPreviewTab(isWeb && Platform.OS === 'web' ? 'run' : 'code');
    setPreviewCopied(false);
    setPreviewFile({ filename, content, isWeb });
  };

  // --- PLUGINS & ECOSYSTEM SCREEN ---
  if (currentScreen === 'plugins') {
    return <PluginsScreen containerStyle={containerStyle} plugins={plugins} updatePlugin={updatePlugin} onBack={() => setCurrentScreen('chat')} />;
  }

  if (currentScreen === 'settings') {
    return (
      <SettingsScreen
        containerStyle={containerStyle} onBack={() => setCurrentScreen('chat')} showKeys={showKeys} setShowKeys={setShowKeys}
        geminiKey={geminiKey} handleGeminiKeyChange={handleGeminiKeyChange} apiKey={apiKey} handleApiKeyChange={handleApiKeyChange}
        anthropicKey={anthropicKey} handleAnthropicKeyChange={handleAnthropicKeyChange} tavilyKey={tavilyKey} handleTavilyKeyChange={handleTavilyKeyChange}
        userContext={userContext} handleContextChange={handleContextChange}
        onClearCredentials={clearSavedCredentials} onClearLocalData={clearAllLocalData}
      />
    );
  }

  const activeProvider = providers.find(p => p.id === selectedCompanyId) || providers[0];
  const displayedModels = modelSearch.trim()
    ? (allLiveModels.length > 0 ? allLiveModels : providers.flatMap(p => p.models))
        .filter(m => m.name.toLowerCase().includes(modelSearch.toLowerCase()) || m.id.toLowerCase().includes(modelSearch.toLowerCase()))
        .slice(0, 25)
    : activeProvider.models;
  const hasAnyKey = Boolean(apiKey.trim() || geminiKey.trim() || anthropicKey.trim());
  const canSend = inputText.trim().length > 0 || attachments.length > 0;
  const activePluginsCount = Object.values(plugins).filter(p => p.enabled && p.token).length;

  return (
    <SafeAreaView style={containerStyle}>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.canvas} />
      <View style={styles.header}>
        <View style={[styles.headerInner, isNarrow && styles.headerInnerNarrow]}>
          <View style={styles.headerBrandCluster}>
            <TouchableOpacity onPress={openMenu} style={styles.headerActionBtn} activeOpacity={0.7} accessibilityLabel="Open chat history and settings">
              <Text style={styles.headerActionGlyph}>☰</Text>
            </TouchableOpacity>
            {isNarrow ? (
              <Text style={styles.headerBrandText}>Tessarc</Text>
            ) : (
              <>
                <View style={styles.headerBrandMark}><Text style={styles.headerBrandMarkText}>T</Text></View>
                <Text style={styles.headerBrandText}>Tessarc</Text>
              </>
            )}
          </View>
          <TouchableOpacity onPress={openModelSheet} style={[styles.modelBtn, { maxWidth: Math.max(136, Math.min(360, windowWidth - (isNarrow ? 208 : 220))) }]} activeOpacity={0.8} accessibilityLabel="Change model">
            <View style={[styles.liveDot, { backgroundColor: selectedModel.free ? PALETTE.accent : PALETTE.accent }]} />
            <Text style={styles.modelBtnText} numberOfLines={1}>{selectedModel.name}</Text>
            <Text style={styles.modelBtnChevron}>▾</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={startNewChat} style={styles.headerActionBtn} activeOpacity={0.7} accessibilityLabel="New chat">
            <Text style={styles.headerActionGlyph}>＋</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Modal visible={showInfoModal} transparent animationType="fade" onRequestClose={() => setShowInfoModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.noticeCard}>
            <View style={styles.noticeHeaderRow}>
              <View style={styles.noticeHeaderOrb}><Text style={styles.noticeHeaderGlyph}>✧</Text></View>
              <Text style={styles.noticeHeader}>About Tessarc</Text>
            </View>
            <View style={styles.infoRow}>
              <View style={styles.infoIconTile}><Text style={styles.infoIconGlyph}>🔒</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.infoItemTitle}>Local-First Privacy</Text>
                <Text style={styles.infoItemBody}>Chat history stays in local app storage. Provider keys and plugin tokens use OS secure storage on iOS and Android; web credentials use browser storage and are not encrypted by Tessarc. Demo messages pass through Tessarc's server, and search or pasted links may use third-party services.</Text>
              </View>
            </View>
            <View style={styles.infoRow}>
              <View style={styles.infoIconTile}><Text style={styles.infoIconGlyph}>🌐</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.infoItemTitle}>Smart Multi-Query Web Search</Text>
                <Text style={styles.infoItemBody}>Toggle 🌐 to split questions into parallel web searches, read live full-page extracts, cross-check facts, and cite clickable sources.</Text>
              </View>
            </View>
            <View style={styles.infoRow}>
              <View style={styles.infoIconTile}><Text style={styles.infoIconGlyph}>📄</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.infoItemTitle}>Direct File Export & Live Preview</Text>
                <Text style={styles.infoItemBody}>Ask Tessarc to put code or data in a file to export .html, .csv, .py, .lua, .js, .md, or .txt. HTML files run live right inside the app.</Text>
              </View>
            </View>
            <View style={styles.infoRow}>
              <View style={styles.infoIconTile}><Text style={styles.infoIconGlyph}>🔌</Text></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.infoItemTitle}>Live Developer Plugins</Text>
                <Text style={styles.infoItemBody}>Connect GitHub, Vercel, Supabase, and Figma via the Plugins menu in the sidebar for live repo & deployment inspection.</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.noticeBtnSecondary} onPress={() => Linking.openURL(GITHUB_URL)} activeOpacity={0.7} accessibilityLabel="Inspect source code on GitHub">
              <Text style={[styles.noticeBtnSecondaryText, { color: PALETTE.accent }]}>Inspect Source Code on GitHub ↗</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.noticeBtnPrimary} onPress={() => setShowInfoModal(false)} activeOpacity={0.8} accessibilityLabel="Close About Tessarc modal">
              <Text style={styles.noticeBtnPrimaryText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(previewFile)} animationType="slide" onRequestClose={() => setPreviewFile(null)}>
        <SafeAreaView style={styles.previewModalRoot}>
          <View style={styles.previewModalHeader}>
            <TouchableOpacity onPress={() => setPreviewFile(null)} style={styles.previewCloseBtn} accessibilityLabel="Close file preview"><Text style={styles.previewCloseTxt}>✕</Text></TouchableOpacity>
            <Text style={styles.previewFileTitle} numberOfLines={1}>{previewFile?.filename}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity onPress={() => { if (typeof navigator !== 'undefined' && navigator?.clipboard && previewFile) navigator.clipboard.writeText(previewFile.content); setPreviewCopied(true); setTimeout(() => setPreviewCopied(false), 1800); }} style={styles.previewActionBtn} accessibilityLabel="Copy file content">
                <Text style={styles.previewActionTxt}>{previewCopied ? 'Copied ✓' : 'Copy'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => previewFile && downloadFile(previewFile.filename, previewFile.content)} style={[styles.previewActionBtn, styles.previewActionPrimary]} accessibilityLabel="Download file">
                <Text style={styles.previewActionPrimaryTxt}>Download ↓</Text>
              </TouchableOpacity>
            </View>
          </View>
          {previewFile?.isWeb && Platform.OS === 'web' && (
            <View style={styles.previewTabBar}>
              <TouchableOpacity onPress={() => setPreviewTab('run')} style={[styles.previewTabPill, previewTab === 'run' && styles.previewTabActive]} accessibilityLabel="Run live preview">
                <Text style={[styles.previewTabTxt, previewTab === 'run' && { color: PALETTE.canvas }]}>▶ Live Preview</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setPreviewTab('code')} style={[styles.previewTabPill, previewTab === 'code' && styles.previewTabActive]} accessibilityLabel="View code">
                <Text style={[styles.previewTabTxt, previewTab === 'code' && { color: PALETTE.canvas }]}>{'</>'} Code</Text>
              </TouchableOpacity>
            </View>
          )}
          {previewFile && previewTab === 'run' && previewFile.isWeb && Platform.OS === 'web' ? (
            <View style={{ flex: 1, padding: 12 }}>
              {React.createElement('iframe', {
                srcDoc: previewFile.content,
                sandbox: 'allow-scripts allow-forms',
                style: { width: '100%', height: '100%', border: 'none', borderRadius: 16, backgroundColor: PALETTE.panel }
              })}
            </View>
          ) : (
            <ScrollView style={{ flex: 1, padding: 14 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  {(previewFile?.content || '').split('\n').map((line, idx) => (
                    <View key={idx} style={styles.codeLineRow}>
                      <Text style={styles.lineNum}>{idx + 1}</Text>
                      <Text style={styles.codeText}>{line || ' '}</Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
              <View style={{ height: 40 }} />
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      <Modal visible={showNoticeModal && !hasAnyKey && !dontShowAgain} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.noticeCard}>
            <View style={styles.noticeHeaderRow}>
              <View style={styles.noticeHeaderOrb}><Text style={styles.noticeHeaderGlyph}>🔑</Text></View>
              <Text style={styles.noticeHeader}>Connect Free API Key</Text>
            </View>
            <Text style={styles.noticeBody}>Add a Google Gemini key or an OpenRouter key in Settings. Your keys are stored locally on this device.</Text>
            <TouchableOpacity style={styles.noticeBtnPrimary} onPress={() => { setShowNoticeModal(false); setCurrentScreen('settings'); }} activeOpacity={0.8} accessibilityLabel="Go to Settings">
              <Text style={styles.noticeBtnPrimaryText}>Go to Settings ⚙</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.noticeBtnSecondary} onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} activeOpacity={0.7} accessibilityLabel="Get free Google Gemini key">
              <Text style={styles.noticeBtnSecondaryText}>Get Free Google Gemini Key ↗</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.checkboxContainer} onPress={toggleDontShowAgain} activeOpacity={0.8} accessibilityLabel="Don't show this again">
              <View style={[styles.checkboxBox, dontShowAgain && styles.checkboxChecked]}>{dontShowAgain && <Text style={styles.checkboxCheck}>✓</Text>}</View>
              <Text style={styles.checkboxLabel}>Don't show this again</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.noticeDismiss} onPress={() => setShowNoticeModal(false)} activeOpacity={0.7} accessibilityLabel="Dismiss notice">
              <Text style={styles.noticeDismissText}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showModels} transparent animationType="none" onRequestClose={closeModelSheet}>
        <Animated.View style={[styles.sheetBackdrop, { opacity: sheetFade }]}>
          <Pressable style={{ flex: 1 }} onPress={closeModelSheet} accessibilityLabel="Close model picker" />
          <Animated.View style={[styles.sheetContainer, { transform: [{ translateY: sheetY }] }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.sheetTitle}>Select Model</Text>
                {isLiveSynced && <View style={styles.liveBadge}><Text style={styles.liveBadgeText}>● Live</Text></View>}
              </View>
              <TouchableOpacity onPress={closeModelSheet} style={styles.sheetClosePill} accessibilityLabel="Close model picker"><Text style={styles.dropdownCloseBtn}>✕</Text></TouchableOpacity>
            </View>
            <TextInput style={styles.sheetSearchInput} value={modelSearch} onChangeText={setModelSearch} placeholder="Search all models (hydrogen, gemini, claude)..." placeholderTextColor={PALETTE.muted} autoCapitalize="none" />
            {modelCatalogStatus === 'loading' && <Text style={styles.catalogHint}>Checking the live OpenRouter model catalog…</Text>}
            {modelCatalogStatus === 'error' && <Text style={styles.catalogHint}>Live model catalog unavailable. Showing built-in options; some models may be outdated.</Text>}
            {!modelSearch.trim() && (
              <View style={styles.companyTabsWrap}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }}>
                  {providers.map((p) => {
                    const active = p.id === activeProvider.id;
                    return (
                      <TouchableOpacity key={p.id} onPress={() => switchCompanyTab(p.id)} style={[styles.companyPill, active && styles.companyPillActive]} activeOpacity={0.8} accessibilityLabel={`Show ${p.name} models`}>
                        <Text style={[styles.companyPillText, active && styles.companyPillTextActive]}>{p.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}
            <Animated.ScrollView style={[styles.sheetList, { opacity: listFade }]} showsVerticalScrollIndicator={false}>
              {displayedModels.length === 0 ? (
                <Text style={styles.emptySearchText}>No models found for "{modelSearch}"</Text>
              ) : (
                displayedModels.map((m) => {
                  const isSelected = selectedModel.id === m.id;
                  return (
                    <TouchableOpacity key={m.id} style={[styles.modelCard, isSelected && styles.modelCardActive]} onPress={() => { setSelectedModel(m); closeModelSheet(); }} activeOpacity={0.75} accessibilityLabel={`Select ${m.name}`}>
                      <View style={{ flex: 1, marginRight: 10, minWidth: 0 }}>
                        <Text style={[styles.modelCardTitle, isSelected && styles.modelCardTitleActive]} numberOfLines={1}>{m.name}</Text>
                        <Text style={styles.modelCardSub} numberOfLines={1}>{m.id}{m.viaOpenRouter ? ' · OpenRouter catalog' : ''}</Text>
                      </View>
                      <View style={styles.modelBadges}>
                        {m.isVision && <View style={styles.visionBadge}><Text style={styles.visionBadgeText}>👁</Text></View>}
                        {m.free && <View style={styles.freeBadge}><Text style={styles.freeBadgeText}>FREE</Text></View>}
                        <View style={[styles.radioCircle, isSelected && styles.radioCircleActive]}>
                          {isSelected && <View style={styles.radioDot} />}
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
              <View style={{ height: 30 }} />
            </Animated.ScrollView>
          </Animated.View>
        </Animated.View>
      </Modal>

      <Modal visible={isModalVisible} transparent animationType="fade">
        <View style={styles.menuOverlay}>
          <Animated.View style={[styles.menuContent, { transform: [{ translateX: slideAnim }] }]}>
            <View style={styles.menuBrandRow}>
              <View style={styles.menuBrandOrb}><Text style={styles.menuBrandGlyph}>✧</Text></View>
              <Text style={styles.menuBrandName}>Tessarc</Text>
              <TouchableOpacity onPress={closeMenu} style={styles.menuCloseBtn} activeOpacity={0.7} accessibilityLabel="Close menu">
                <Text style={styles.menuCloseTxt}>✕</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.newChatBtn} onPress={startNewChat} activeOpacity={0.85} accessibilityLabel="New chat">
              <Text style={styles.newChatBtnText}>＋  New Chat</Text>
            </TouchableOpacity>
            <View style={styles.historyLabelRow}>
              <Text style={styles.historyHeading}>RECENTS</Text>
              {savedChats.length > 0 && <Text style={styles.historyCount}>{savedChats.length}</Text>}
            </View>
            <ScrollView style={styles.chatListScroll} showsVerticalScrollIndicator={false}>
              {savedChats.length === 0 ? <Text style={styles.emptyHistoryText}>No chats yet — start talking!</Text> : savedChats.map(c => (
                <TouchableOpacity key={c.id} style={[styles.historyItem, activeChatId === c.id && styles.activeHistoryItem]} onPress={() => selectChat(c)} activeOpacity={0.75} accessibilityLabel={`Open chat ${c.title}`}>
                  <View style={[styles.historyItemBar, activeChatId === c.id && styles.historyItemBarOn]} />
                  <Text style={[styles.historyItemText, activeChatId === c.id && styles.activeHistoryItemText]} numberOfLines={1}>{c.title}</Text>
                  <TouchableOpacity onPress={(e) => deleteChat(c.id, e)} style={styles.deleteBtn} activeOpacity={0.6} accessibilityLabel="Delete chat">
                    <Text style={styles.deleteBtnText}>✕</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.menuFooter}>
              <TouchableOpacity style={styles.settingsRow} onPress={() => { closeMenu(); setCurrentScreen('settings'); }} activeOpacity={0.7} accessibilityLabel="Open Settings">
                <View style={styles.menuRowIcon}><Text style={styles.menuRowIconGlyph}>⚙</Text></View>
                <Text style={styles.settingsRowText}>Settings</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.settingsRow} onPress={() => { closeMenu(); setCurrentScreen('plugins'); }} activeOpacity={0.7} accessibilityLabel="Open Plugins and Integrations">
                <View style={styles.menuRowIcon}><Text style={styles.menuRowIconGlyph}>🔌</Text></View>
                <Text style={styles.settingsRowText}>Plugins & Integrations</Text>
                {activePluginsCount > 0 && (
                  <View style={styles.activePillSmall}>
                    <Text style={styles.activePillSmallTxt}>{activePluginsCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity style={styles.settingsRow} onPress={() => { closeMenu(); setShowInfoModal(true); }} activeOpacity={0.7} accessibilityLabel="Open About and Privacy">
                <View style={styles.menuRowIcon}><Text style={styles.menuRowIconGlyph}>ⓘ</Text></View>
                <Text style={styles.settingsRowText}>About & Privacy</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
          <Pressable style={styles.menuCloseArea} onPress={closeMenu} accessibilityLabel="Close menu" />
        </View>
      </Modal>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined} style={{ flex: 1, minHeight: 0 }} keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1, minHeight: 0 }}
          contentContainerStyle={[
            styles.chatScrollContent,
            styles.desktopCenter,
            messages.length === 0 && !isLoading && { flexGrow: 1, justifyContent: isNarrow ? 'flex-start' : 'center' }
          ]}
          onContentSizeChange={() => {
            if (!isLoading && messages.length > 0) scrollRef.current?.scrollToEnd({ animated: false });
          }}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 && !isLoading ? (
            <EmptyHero onSelectPrompt={handleSelectStarter} onOpenSettings={() => setCurrentScreen('settings')} onOpenInfo={() => setShowInfoModal(true)} hasKey={hasAnyKey} demoCredits={demoCredits} isNarrow={isNarrow} />
          ) : (
            messages.map((item, index) => (
              <MessageItem
                key={`${activeChatId || 'new'}-${index}`}
                item={item}
                index={index}
                isEditing={editingIndex === index}
                showEditBtn={!isLoading}
                canRetry={!isLoading && index === messages.length - 1 && index > 0 && messages[index - 1]?.role === 'user'}
                onStartEdit={startEdit}
                onRetry={retryMessage}
                onOpenPreview={openFilePreview}
              />
            ))
          )}
          {isLoading && (streamingText ? (
            <View style={styles.aiMsg}>
              <View style={styles.aiAvatarColumn}>
                <View style={styles.aiAvatar}><Text style={styles.aiAvatarGlyph}>✧</Text></View>
              </View>
              <View style={styles.aiMsgBody}>
                <Text style={styles.msgText}>{streamingText.replace(/\*\*/g, '')}</Text>
                <View style={styles.agentStreamStatus} accessibilityLiveRegion="polite">
                  <ThinkingOrb compact />
                  <Text style={styles.agentStreamText} numberOfLines={1}>
                    {thinkingStatus || (agentMode === 'build' ? 'Building your implementation…' : webSearchOn ? 'Synthesizing sourced findings…' : 'Writing your answer…')}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <ThinkingIndicator
              statusText={thinkingStatus}
              webActive={webSearchOn}
              agentMode={agentMode}
              taskText={[...messages].reverse().find(message => message.role === 'user')?.content || ''}
            />
          ))}
        </ScrollView>

        {mediaNotice ? <Text style={[styles.mediaNoticeText, styles.desktopCenter]}>{mediaNotice}</Text> : null}

        {editingIndex !== null && (
          <View style={[styles.editingBanner, styles.desktopCenter]}>
            <Text style={styles.editingBannerText}>✎ Editing message (rewinds chat below)</Text>
            <TouchableOpacity onPress={cancelEdit} activeOpacity={0.7} accessibilityLabel="Cancel editing"><Text style={styles.editingCancelText}>Cancel ✕</Text></TouchableOpacity>
          </View>
        )}

        {attachments.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.previewBar, styles.desktopCenter]}>
            {attachments.map((att, idx) => (
              <View key={idx} style={styles.previewCard}>
                <Image source={{ uri: att.preview }} style={styles.previewThumb} />
                <Text style={styles.previewLabel}>{att.label}</Text>
                <TouchableOpacity onPress={() => setAttachments(prev => prev.filter((_, i) => i !== idx))} style={styles.removeAttBtn} activeOpacity={0.6} accessibilityLabel="Remove attachment">
                  <Text style={styles.removeAttText}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        )}

        <View style={styles.inputOuter}>
          <View style={[styles.agentModeToolbar, styles.desktopCenter]}>
            <View style={styles.agentModeHeading}>
              <Text style={styles.agentModeLabel}>Mode</Text>
              <Text style={styles.agentModeHint} numberOfLines={1}>
                {agentMode === 'build' ? 'Implementation focused' : agentMode === 'research' ? 'Use live sources' : 'Choose automatically'}
              </Text>
            </View>
            <View style={styles.agentModeChoices}>
              {AGENT_MODES.map(mode => {
                const active = agentMode === mode.id;
                return (
                  <TouchableOpacity
                    key={mode.id}
                    onPress={() => chooseAgentMode(mode.id)}
                    style={[styles.agentModeChip, active && styles.agentModeChipOn]}
                    activeOpacity={0.82}
                    accessibilityLabel={`Switch to ${mode.label} agent mode`}
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.agentModeChipIcon, active && styles.agentModeChipIconOn]}>{mode.icon}</Text>
                    <Text style={[styles.agentModeChipText, active && styles.agentModeChipTextOn]}>{mode.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <View style={[styles.inputContainer, isNarrow && styles.inputContainerNarrow, styles.desktopCenter]}>
            <View style={styles.composerActionRow}>
              <TouchableOpacity style={styles.composerActionButton} onPress={handlePickMedia} activeOpacity={0.75} accessibilityLabel={`Attach images or videos, up to ${MAX_MEDIA_FILES}`}>
                <Text style={styles.composerActionIcon}>＋</Text>
                <Text style={styles.composerActionText}>{isNarrow ? 'Attach' : 'Attach media'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.composerActionButton, activePluginsCount > 0 && styles.composerActionButtonOn]} onPress={() => setCurrentScreen('plugins')} activeOpacity={0.75} accessibilityLabel="Open plugins and integrations">
                <Text style={styles.composerActionIcon}>◇</Text>
                <Text style={styles.composerActionText}>Plugins</Text>
                {activePluginsCount > 0 && <View style={styles.composerActionCount}><Text style={styles.composerActionCountText}>{activePluginsCount}</Text></View>}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.composerActionButton, webSearchOn && styles.composerActionButtonOn]}
                onPress={() => {
                  const enabled = !webSearchOn;
                  setWebSearchOn(enabled);
                  if (enabled && agentMode === 'auto') setAgentMode('research');
                  else if (!enabled && agentMode === 'research') setAgentMode('auto');
                }}
                activeOpacity={0.75}
                accessibilityLabel={webSearchOn ? 'Turn off web research' : 'Turn on web research'}
                accessibilityState={{ selected: webSearchOn }}
              >
                <Text style={styles.composerActionIcon}>⌕</Text>
                <Text style={styles.composerActionText}>{isNarrow ? 'Web' : 'Web search'}</Text>
              </TouchableOpacity>
              {attachments.length > 0 && (
                <Text style={styles.attachmentCountText}>{attachments.length} attached</Text>
              )}
            </View>
            <View style={styles.composerInputRow}>
              <TextInput
                style={[styles.input, isNarrow && styles.inputNarrow]}
                value={inputText}
                onChangeText={setInputText}
                placeholder={editingIndex !== null ? 'Edit your message…' : agentMode === 'build' ? (isNarrow ? 'Build or debug…' : 'Describe what to build or paste an error…') : agentMode === 'research' ? (isNarrow ? 'Research…' : 'What should I investigate?…') : (hasAnyKey ? (isNarrow ? 'Message Tessarc…' : 'Ask Tessarc anything…') : (isNarrow ? `Demo · ${demoCredits} left · Ask…` : `Demo mode · ${demoCredits} messages left`))}
                placeholderTextColor={PALETTE.muted}
                onSubmitEditing={() => sendMessage()}
                blurOnSubmit={false}
                returnKeyType="send"
              />
              {isLoading ? (
                <TouchableOpacity style={[styles.sendBtn, isNarrow && styles.sendBtnNarrow, styles.sendBtnStop]} onPress={stopGeneration} activeOpacity={0.8} accessibilityLabel="Stop generation">
                  <Text style={styles.sendTxtStop}>■</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={[styles.sendBtn, isNarrow && styles.sendBtnNarrow, !canSend && styles.sendBtnIdle, editingIndex !== null && styles.sendBtnEdit]} onPress={() => sendMessage()} disabled={!canSend} activeOpacity={0.8} accessibilityLabel={editingIndex !== null ? 'Send edited message' : 'Send message'}>
                  <Text style={[styles.sendTxt, { color: editingIndex !== null ? PALETTE.canvas : (canSend ? PALETTE.canvas : PALETTE.muted) }]}>{editingIndex !== null ? '✓' : '↑'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
