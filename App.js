import React, { useState, useRef, useEffect, memo } from 'react';
import {
  StyleSheet, Text, View, TextInput, TouchableOpacity, Image,
  SafeAreaView, KeyboardAvoidingView, Platform,
  StatusBar, Modal, Pressable, Animated, ScrollView, Linking,
  useWindowDimensions
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';


// ===== constants =====
const GITHUB_URL = 'https://github.com/ahalll760/Tessera';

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
  { icon: '</>', title: 'Build & run a live file', sub: 'Interactive HTML preview', prompt: 'Put a fun retro snake game into a file called snake.html' },
  { icon: '⇄', title: 'Compare AI strengths', sub: 'Gemini vs Claude vs DeepSeek', prompt: 'Compare Gemini, Claude, and DeepSeek—which one should I pick for coding vs writing?' },
  { icon: '⊞', title: 'Export structured file', sub: 'Download CSV, Python, Lua, MD', prompt: 'Put a 7-day beginner workout and meal schedule into a file called plan.csv' },
  { icon: '⊕', title: 'Search the live web', sub: 'Real-time + clickable sources', prompt: 'What are the biggest AI & tech news stories right now?', web: true }
];

const EXT_MAP = { javascript: 'js', js: 'js', jsx: 'jsx', ts: 'ts', python: 'py', py: 'py', lua: 'lua', html: 'html', css: 'css', json: 'json', csv: 'csv', sql: 'sql', sh: 'sh', md: 'md', txt: 'txt' };
const WMO = { 0:'Clear sky', 1:'Mainly clear', 2:'Partly cloudy', 3:'Overcast', 45:'Foggy', 48:'Foggy', 51:'Light drizzle', 53:'Drizzle', 61:'Light rain', 63:'Rain', 65:'Heavy rain', 71:'Light snow', 73:'Snow', 80:'Rain showers', 95:'Thunderstorm' };

// ===== api/http =====
const fetchWithTimeout = async (url, options = {}, ms = 7500) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
};

const fetchUrlContent = async (rawUrl, maxChars = 5500) => {
  const cleanUrl = rawUrl.replace(/[),.;]+$/, '');
  let domain = cleanUrl;
  try { domain = new URL(cleanUrl).hostname.replace(/^www\./, ''); } catch {}
  try {
    const res = await fetchWithTimeout(`https://r.jina.ai/${cleanUrl}`, {}, 7500);
    if (!res.ok) return { url: cleanUrl, domain, text: null };
    const txt = await res.text();
    return { url: cleanUrl, domain, text: txt && txt.trim().length > 25 ? txt.trim().slice(0, maxChars) : null };
  } catch {
    return { url: cleanUrl, domain, text: null };
  }
};

const readSSE = async (res, onEvent, onPulse) => {
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  const processLines = (lines) => {
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const payload = t.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try { onEvent(JSON.parse(payload)); } catch {}
    }
  };
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    onPulse();
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    processLines(lines);
  }
  buffer += decoder.decode();
  if (buffer.trim()) processLines(buffer.split(/\r?\n/));
};

// ===== api/weather =====
const fetchLiveWeather = async (rawCity) => {
  try {
    const clean = rawCity.split(',')[0].trim();
    let geo = await fetchWithTimeout(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(rawCity)}&count=1&format=json`).then(r => r.json());
    if (!geo?.results?.length) geo = await fetchWithTimeout(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=1&format=json`).then(r => r.json());
    if (!geo?.results?.length) return { text: `Location "${rawCity}" not found.`, sources: [] };
    const loc = geo.results[0];
    const w = await fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto`).then(r => r.json());
    const c = w.current;
    return {
      text: `LIVE WEATHER for ${loc.name}, ${loc.country}: ${c.temperature_2m}°C (feels like ${c.apparent_temperature}°C), ${WMO[c.weather_code] || 'Variable'}, Humidity ${c.relative_humidity_2m}%, Wind ${c.wind_speed_10m} km/h. High ${w.daily.temperature_2m_max[0]}°C / Low ${w.daily.temperature_2m_min[0]}°C.`,
      sources: [{ url: 'https://open-meteo.com/', domain: 'open-meteo.com', title: `Open-Meteo (${loc.name})` }]
    };
  } catch {
    return { text: 'Weather service temporarily unreachable.', sources: [] };
  }
};

// ===== api/search =====
// Parse clean DuckDuckGo Lite results fetched via Jina Reader (CORS-safe, zero API key required)
const parseDdgMarkdown = (md) => {
  const results = [];
  const seen = new Set();
  const lines = (md || '').split(/\r?\n/);
  const linkRe = /^\s*\d+\.\s*\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/;

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(linkRe);
    if (!m) continue;
    const title = m[1].replace(/\*\*/g, '').trim();
    const rawHref = m[2].trim();
    if (rawHref.includes('/y.js') || rawHref.includes('ad_provider') || rawHref.includes('ad_domain')) continue;

    let finalUrl = rawHref;
    try {
      const u = new URL(rawHref);
      const uddg = u.searchParams.get('uddg');
      if (uddg) finalUrl = decodeURIComponent(uddg);
    } catch {}

    if (!finalUrl.startsWith('http') || finalUrl.includes('duckduckgo.com')) continue;
    if (seen.has(finalUrl)) continue;
    seen.add(finalUrl);

    let snippet = '';
    for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
      const nextLine = lines[j].trim();
      if (!nextLine) continue;
      if (/^\d+\.\s*\[/.test(nextLine)) break;
      if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(nextLine)) continue;
      snippet += (snippet ? ' ' : '') + nextLine.replace(/\*\*/g, '');
    }

    let domain = finalUrl;
    try { domain = new URL(finalUrl).hostname.replace(/^www\./, ''); } catch {}
    results.push({ title, url: finalUrl, domain, snippet: snippet.slice(0, 380) });
  }
  return results;
};

const searchSingleQuery = async (query, tavilyKey = '') => {
  // 1) Optional Tavily AI Search if user added a free Tavily key in Settings
  if (tavilyKey && tavilyKey.trim()) {
    try {
      const res = await fetchWithTimeout('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: tavilyKey.trim(),
          query,
          search_depth: 'advanced',
          max_results: 5,
          include_answer: false
        })
      }, 8500);
      if (res.ok) {
        const data = await res.json();
        const items = (data?.results || []).map(r => {
          let domain = r.url;
          try { domain = new URL(r.url).hostname.replace(/^www\./, ''); } catch {}
          return { title: r.title || domain, url: r.url, domain, snippet: (r.content || '').slice(0, 450) };
        });
        if (items.length > 0) return items;
      }
    } catch {}
  }

  // 2) Built-in Zero-Key Live Web Search (DuckDuckGo Lite via r.jina.ai)
  try {
    const res = await fetchWithTimeout(`https://r.jina.ai/https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`, {}, 8000);
    if (res.ok) {
      const md = await res.text();
      const parsed = parseDdgMarkdown(md);
      if (parsed.length > 0) return parsed.slice(0, 6);
    }
  } catch {}

  // 3) Resilient Multi-Index Fallback (Hacker News Algolia + Wikipedia Extracts)
  const fallbackResults = [];
  await Promise.all([
    fetchWithTimeout(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&hitsPerPage=4`, {}, 5000)
      .then(r => r.json())
      .then(data => {
        (data?.hits || []).forEach(h => {
          const targetUrl = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
          let domain = targetUrl;
          try { domain = new URL(targetUrl).hostname.replace(/^www\./, ''); } catch {}
          if (h.title) {
            fallbackResults.push({
              title: h.title,
              url: targetUrl,
              domain,
              snippet: h.story_text ? h.story_text.replace(/<[^>]*>/g, '').slice(0, 300) : `Published ${h.created_at?.slice(0, 10) || ''} (${h.points || 0} pts)`
            });
          }
        });
      })
      .catch(() => {}),
    fetchWithTimeout(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=&format=json&origin=*`, {}, 5000)
      .then(r => r.json())
      .then(data => {
        (data?.query?.search || []).slice(0, 3).forEach(h => {
          fallbackResults.push({
            title: `${h.title} (Wikipedia)`,
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}`,
            domain: 'en.wikipedia.org',
            snippet: (h.snippet || '').replace(/<[^>]*>/g, '')
          });
        });
      })
      .catch(() => {})
  ]);
  return fallbackResults;
};

// Full Agentic Search Pipeline: Parallel Sub-Query Fan-Out + Deep Live Page Reading
const fetchSmartWebSearch = async (rawQueryBlock, tavilyKey = '', onStatus = () => {}) => {
  const queries = rawQueryBlock
    .split('|')
    .map(q => q.trim())
    .filter(q => q.length > 1)
    .slice(0, 3);

  if (!queries.length) return { text: 'No valid search queries generated.', sources: [] };

  onStatus(queries.length > 1
    ? `🌐 Searching ${queries.length} angles (${queries[0].slice(0, 26)}...)...`
    : `🌐 Searching live web (${queries[0].slice(0, 32)})...`
  );

  const perQueryLists = await Promise.all(queries.map(q => searchSingleQuery(q, tavilyKey)));

  const merged = [];
  const seenUrls = new Set();
  perQueryLists.forEach((list, qIdx) => {
    list.forEach(item => {
      if (!item?.url || seenUrls.has(item.url)) return;
      seenUrls.add(item.url);
      merged.push({ ...item, subQuery: queries[qIdx] });
    });
  });

  if (merged.length === 0) {
    return { text: 'No live web results found for those queries.', sources: [] };
  }

  // Deep-read top 2 real webpages in parallel so the AI sees full page facts, not just short snippets
  const candidatesToRead = merged
    .filter(item => !/\.(pdf|zip|mp4|png|jpg)$/i.test(item.url))
    .slice(0, 2);

  let deepExtracts = [];
  if (candidatesToRead.length > 0) {
    onStatus(`🌐 Reading ${candidatesToRead.map(c => c.domain).join(' & ')}...`);
    const fetchedPages = await Promise.all(candidatesToRead.map(c => fetchUrlContent(c.url, 4200)));
    deepExtracts = fetchedPages.filter(p => p && p.text);
  }

  const summaryBlock = merged.slice(0, 10).map((item, idx) =>
    `[${idx + 1}] ${item.title}\nSource: ${item.domain} (${item.url})\nSnippet: ${item.snippet || 'No snippet'}`
  ).join('\n\n');

  const deepBlock = deepExtracts.length > 0
    ? '\n\n=== DEEP PAGE EXTRACTS ===\n' + deepExtracts.map(p =>
        `[FULL PAGE EXTRACT FROM ${p.domain} (${p.url})]\n${p.text}\n[END EXTRACT]`
      ).join('\n\n')
    : '';

  const sources = merged.slice(0, 8).map(item => ({
    url: item.url,
    domain: item.domain,
    title: item.title
  }));

  return {
    text: `=== LIVE WEB SEARCH RESULTS ===\nQueries run: ${queries.join(' | ')}\n\n${summaryBlock}${deepBlock}`,
    sources
  };
};

// ===== api/plugins =====
// Real Live Developer Plugin Execution (GitHub, Vercel, Supabase, Figma)
const executeDeveloperPlugin = async (provider, rawAction, pluginsState) => {
  const key = (provider || '').toLowerCase().trim();
  const cfg = pluginsState?.[key];
  if (!cfg?.enabled || !cfg?.token?.trim()) {
    return { text: `Plugin "${key}" is not enabled or has no token configured.`, sources: [] };
  }
  const token = cfg.token.trim();
  const action = (rawAction || '').trim();

  try {
    if (key === 'github') {
      const ghHeaders = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
      if (!action || /^repos$/i.test(action)) {
        const repos = await fetchWithTimeout('https://api.github.com/user/repos?sort=updated&per_page=15', { headers: ghHeaders }).then(r => r.json());
        if (!Array.isArray(repos)) return { text: `GitHub API error: ${repos?.message || 'Invalid token'}`, sources: [] };
        return {
          text: `GITHUB REPOSITORIES (${repos.length} most recent):\n` + repos.map(r =>
            `- ${r.full_name} (${r.private ? 'Private' : 'Public'}, ${r.language || 'n/a'}, ★${r.stargazers_count}) — ${r.description || 'No description'} | Updated: ${r.updated_at?.slice(0, 10)}`
          ).join('\n'),
          sources: [{ url: 'https://github.com', domain: 'github.com', title: 'GitHub API' }]
        };
      }
      // Inspect repo or file: owner/repo or owner/repo/path/to/file
      const parts = action.replace(/^repo\s+/i, '').replace(/^file\s+/i, '').trim().split('/').filter(Boolean);
      if (parts.length >= 2) {
        const owner = parts[0];
        const repo = parts[1];
        const subPath = parts.slice(2).join('/');
        const apiUrl = subPath
          ? `https://api.github.com/repos/${owner}/${repo}/contents/${subPath}`
          : `https://api.github.com/repos/${owner}/${repo}/contents`;
        const data = await fetchWithTimeout(apiUrl, { headers: ghHeaders }).then(r => r.json());
        if (Array.isArray(data)) {
          return {
            text: `FILES IN ${owner}/${repo}/${subPath}:\n` + data.map(f => `- [${f.type}] ${f.path} (${f.size || 0} bytes)`).join('\n'),
            sources: [{ url: `https://github.com/${owner}/${repo}`, domain: 'github.com', title: `${owner}/${repo}` }]
          };
        }
        if (data?.content && data.encoding === 'base64' && typeof atob === 'function') {
          const decoded = atob(data.content.replace(/\n/g, '')).slice(0, 7000);
          return {
            text: `FILE CONTENT (${owner}/${repo}/${subPath}):\n${decoded}`,
            sources: [{ url: data.html_url || `https://github.com/${owner}/${repo}`, domain: 'github.com', title: `${owner}/${repo}` }]
          };
        }
        return { text: `GitHub response: ${JSON.stringify(data).slice(0, 2000)}`, sources: [] };
      }
    }

    if (key === 'vercel') {
      const vHeaders = { Authorization: `Bearer ${token}` };
      if (/deploy/i.test(action)) {
        const d = await fetchWithTimeout('https://api.vercel.com/v6/deployments?limit=10', { headers: vHeaders }).then(r => r.json());
        const list = d?.deployments || [];
        return {
          text: list.length
            ? `VERCEL DEPLOYMENTS:\n` + list.map(x => `- ${x.name}: state=${x.state || x.readyState} | url=https://${x.url} | created=${new Date(x.created).toISOString().slice(0, 16)}`).join('\n')
            : `Vercel response: ${d?.error?.message || 'No deployments found.'}`,
          sources: [{ url: 'https://vercel.com/dashboard', domain: 'vercel.com', title: 'Vercel Deployments' }]
        };
      }
      const p = await fetchWithTimeout('https://api.vercel.com/v9/projects?limit=15', { headers: vHeaders }).then(r => r.json());
      const projects = p?.projects || [];
      return {
        text: projects.length
          ? `VERCEL PROJECTS:\n` + projects.map(x => `- ${x.name} (framework: ${x.framework || 'static/custom'}) | updated: ${new Date(x.updatedAt).toISOString().slice(0, 10)}`).join('\n')
          : `Vercel response: ${p?.error?.message || 'No projects found.'}`,
        sources: [{ url: 'https://vercel.com/dashboard', domain: 'vercel.com', title: 'Vercel Projects' }]
      };
    }

    if (key === 'supabase') {
      const sb = await fetchWithTimeout('https://api.supabase.com/v1/projects', {
        headers: { Authorization: `Bearer ${token}` }
      }).then(r => r.json());
      if (Array.isArray(sb)) {
        return {
          text: `SUPABASE PROJECTS:\n` + sb.map(x => `- ${x.name} (ref: ${x.id}, region: ${x.region}, status: ${x.status})`).join('\n'),
          sources: [{ url: 'https://supabase.com/dashboard', domain: 'supabase.com', title: 'Supabase' }]
        };
      }
      return { text: `Supabase API response: ${sb?.message || JSON.stringify(sb).slice(0, 1000)}`, sources: [] };
    }

    if (key === 'figma') {
      const fileKey = action.replace(/^file\s+/i, '').trim();
      if (!fileKey) return { text: 'Ask the user for the Figma file key from their Figma URL (figma.com/design/<FILE_KEY>/...).', sources: [] };
      const fg = await fetchWithTimeout(`https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}?depth=2`, {
        headers: { 'X-Figma-Token': token }
      }).then(r => r.json());
      if (fg?.name) {
        const pages = (fg.document?.children || []).map(p => `- Page "${p.name}" (${(p.children || []).length} top-level frames)`).join('\n');
        return {
          text: `FIGMA FILE "${fg.name}" (lastModified: ${fg.lastModified}):\n${pages}`,
          sources: [{ url: `https://www.figma.com/file/${fileKey}`, domain: 'figma.com', title: fg.name }]
        };
      }
      return { text: `Figma API error: ${fg?.err || 'Could not load Figma file.'}`, sources: [] };
    }
  } catch (err) {
    return { text: `${key} plugin network/CORS error: ${err.message}`, sources: [] };
  }
  return { text: `Unsupported plugin command for ${key}.`, sources: [] };
};

// ===== api/chat =====
// anthropic/claude-sonnet-5.5 (OpenRouter style) -> claude-sonnet-5-5 (Anthropic API)
const toAnthropicModelId = (id) => id.replace(/^anthropic\//, '').split(':')[0].replace(/\./g, '-');

// Decides which provider a request goes to, so each key is only sent to its own company.
const routeFor = (modelId, { geminiKey, anthropicKey }) => {
  const isGeminiModel = modelId.startsWith('google/') && /gemini|hydrogen/.test(modelId);
  const isClaudeModel = modelId.startsWith('anthropic/');
  return {
    isGeminiModel,
    isClaudeModel,
    useDirectGemini: isGeminiModel && Boolean(geminiKey.trim()),
    useDirectClaude: isClaudeModel && Boolean(anthropicKey.trim())
  };
};

// Builds the function that performs one model call for a single sendMessage run.
const createModelCaller = ({
  selectedModel, apiKey, geminiKey, anthropicKey, userContext, plugins, isDemoMode, wantsLinks,
  chatHistory, allFrames, urlContextText, controller, resetWatchdog, resetStream, pushChunk,
  getStreamText, setThinkingStatus, spendDemoCredit, projectContext
}) => {
  const { isGeminiModel, useDirectGemini, useDirectClaude } = routeFor(selectedModel.id, { geminiKey, anthropicKey });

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
        body: JSON.stringify({ messages: recentMsgs })
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data?.error || 'Demo service unavailable. Add your own free Gemini key in Settings!');

      if (msgsToSend === chatHistory) {
        spendDemoCredit();
      }

      return { raw: data.text || '', annotations: [] };
    }

    const now = new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
    let systemPrompt = `You are Tessarc, a smart, witty AI assistant powered by ${selectedModel.name}. Current date/time: ${now}. Trust this date over pre-training cutoffs. Match the user's tone and language naturally. Use emojis naturally 😂✨. If [LIVE WEBPAGE CONTENT] or [LIVE WEB SEARCH RESULTS] is included, ground your answer in those verified facts and NEVER claim you cannot browse links! If the user pastes code, explain/fix it directly—NEVER run weather/search tools on pasted code.\nCODE VS FILE RULE:\n1) If asked for code normally, output a standard markdown code block (\`\`\`lua ... \`\`\`).\n2) ONLY if asked to "put it in a file" or "create a file", wrap it in [[[FILE:filename.ext]]] and [[[/FILE]]].\n${wantsLinks ? 'The user asked for links, so include the full URLs that answer the request. Never invent one.' : 'Do not write raw URLs or bare website domain names in your reply unless the user asks for them (Tessarc displays clickable source pills).'}`;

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

    if (projectContext && searchMode !== 'plan_search') systemPrompt += projectContext;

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
//  TESSARC v2 DESIGN SYSTEM
//  Deep-navy canvas • indigo accent (#6D9BFF) • card surfaces
//  Micro-labels with letter-spacing • pill buttons • avatars
// ============================================================
const styles = StyleSheet.create({
  // ---------- shell ----------
  container: { flex: 1, flexDirection: 'column', backgroundColor: '#0A0B0F', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0, minHeight: 0, overflow: 'hidden' },
  desktopCenter: { width: '100%', maxWidth: 760, alignSelf: 'center' },

  // ---------- main header ----------
  header: { borderBottomWidth: 1, borderBottomColor: '#1A1D25', paddingVertical: 10, backgroundColor: '#0A0B0F' },
  headerInner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, width: '100%', maxWidth: 820, alignSelf: 'center' },
  headerActionBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#13151C', borderWidth: 1, borderColor: '#22252E', justifyContent: 'center', alignItems: 'center' },
  headerActionGlyph: { color: '#A7AEBB', fontSize: 18, fontWeight: '600' },
  modelBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#13151C', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, maxWidth: 255, borderWidth: 1, borderColor: '#272B36' },
  liveDot: { width: 7, height: 7, borderRadius: 4, marginRight: 8 },
  modelBtnText: { color: '#F2F4F8', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  modelBtnChevron: { color: '#666D7A', fontSize: 11, marginLeft: 6 },

  // ---------- sub-screen header (settings / plugins) ----------
  subHeader: { borderBottomWidth: 1, borderBottomColor: '#1A1D25', paddingVertical: 10 },
  subHeaderInner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, width: '100%', maxWidth: 820, alignSelf: 'center' },
  backCircle: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#13151C', borderWidth: 1, borderColor: '#22252E', justifyContent: 'center', alignItems: 'center' },
  backGlyph: { color: '#A7AEBB', fontSize: 17, fontWeight: '600' },
  subHeaderTitle: { color: '#F2F4F8', fontSize: 17, fontWeight: '800', flex: 1, textAlign: 'center' },

  // ---------- model selection sheet ----------
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(5,6,10,0.75)', justifyContent: 'flex-end', alignItems: 'center' },
  sheetContainer: { backgroundColor: '#0E0F14', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: '#23262F', height: '78%', width: '100%', maxWidth: 640, paddingTop: 10 },
  sheetHandle: { width: 44, height: 4, borderRadius: 2, backgroundColor: '#262A35', alignSelf: 'center', marginBottom: 12, flexShrink: 0 },
  sheetHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12, flexShrink: 0 },
  sheetTitle: { color: '#F2F4F8', fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  liveBadge: { backgroundColor: '#0E1A14', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, borderWidth: 1, borderColor: '#1E4D31' },
  liveBadgeText: { color: '#4ADE80', fontSize: 10, fontWeight: '800' },
  sheetClosePill: { backgroundColor: '#171A22', width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#23262F' },
  dropdownCloseBtn: { color: '#A7AEBB', fontSize: 13, fontWeight: 'bold' },
  sheetSearchInput: { backgroundColor: '#13151C', color: '#F2F4F8', fontSize: 14, marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 14, borderWidth: 1, borderColor: '#272B36', flexShrink: 0 },
  companyTabsWrap: { height: 46, flexShrink: 0, marginBottom: 8, justifyContent: 'center' },
  companyPill: { backgroundColor: '#13151C', paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, borderColor: '#272B36', justifyContent: 'center', alignItems: 'center' },
  companyPillActive: { backgroundColor: '#F2F4F8', borderColor: '#F2F4F8' },
  companyPillText: { color: '#A7AEBB', fontSize: 13, fontWeight: '600' },
  companyPillTextActive: { color: '#0A0B0F', fontWeight: '800' },
  sheetList: { flex: 1, paddingHorizontal: 16 },
  emptySearchText: { color: '#666D7A', fontSize: 14, textAlign: 'center', padding: 30 },
  modelCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#12141B', padding: 14, borderRadius: 16, marginBottom: 8, borderWidth: 1, borderColor: '#1E222B' },
  modelCardActive: { backgroundColor: '#141B2E', borderColor: '#3D5490' },
  modelCardTitle: { color: '#E8ECF4', fontSize: 15, fontWeight: '600', marginBottom: 2 },
  modelCardTitleActive: { color: '#FFFFFF' },
  modelCardSub: { color: '#5B6270', fontSize: 11 },
  modelBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  visionBadge: { backgroundColor: '#1B1E27', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  visionBadgeText: { fontSize: 11 },
  freeBadge: { backgroundColor: '#0E1A14', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: '#1E4D31' },
  freeBadgeText: { color: '#4ADE80', fontSize: 10, fontWeight: '800' },
  radioCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#31363F', alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  radioCircleActive: { borderColor: '#6D9BFF' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#6D9BFF' },

  // ---------- sidebar drawer ----------
  menuOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(5,6,10,0.7)' },
  menuContent: { width: '80%', maxWidth: 320, backgroundColor: '#0D0E13', padding: 18, paddingTop: 46, borderRightWidth: 1, borderRightColor: '#1A1D25' },
  menuCloseArea: { flex: 1 },
  menuBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  menuBrandOrb: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#141B2E', borderWidth: 1, borderColor: '#3D5490', justifyContent: 'center', alignItems: 'center' },
  menuBrandGlyph: { color: '#6D9BFF', fontSize: 16, fontWeight: '700' },
  menuBrandName: { color: '#F2F4F8', fontSize: 18, fontWeight: '800', flex: 1, letterSpacing: -0.3 },
  menuCloseBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#13151C', borderWidth: 1, borderColor: '#22252E', justifyContent: 'center', alignItems: 'center' },
  menuCloseTxt: { color: '#A7AEBB', fontSize: 12, fontWeight: '700' },
  newChatBtn: { backgroundColor: '#6D9BFF', paddingVertical: 13, borderRadius: 14, alignItems: 'center', marginBottom: 20 },
  newChatBtnText: { color: '#0A0E1A', fontSize: 15, fontWeight: '800' },
  historyLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  historyHeading: { color: '#666D7A', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  historyCount: { color: '#4C5260', fontSize: 11, fontWeight: '700' },
  chatListScroll: { flex: 1 },
  emptyHistoryText: { color: '#3F4550', fontSize: 13, fontStyle: 'italic' },
  historyItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, paddingHorizontal: 10, borderRadius: 12, marginBottom: 2 },
  activeHistoryItem: { backgroundColor: '#151823' },
  historyItemBar: { width: 3, height: 16, borderRadius: 2, backgroundColor: 'transparent' },
  historyItemBarOn: { backgroundColor: '#6D9BFF' },
  historyItemText: { color: '#A7AEBB', fontSize: 14, flex: 1 },
  activeHistoryItemText: { color: '#F2F4F8', fontWeight: '600' },
  deleteBtn: { padding: 4 },
  deleteBtnText: { color: '#4C5260', fontSize: 12 },
  menuFooter: { borderTopWidth: 1, borderTopColor: '#1A1D25', paddingTop: 10, gap: 2 },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  menuRowIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#13151C', borderWidth: 1, borderColor: '#22252E', justifyContent: 'center', alignItems: 'center' },
  menuRowIconGlyph: { fontSize: 14 },
  settingsRowText: { color: '#D7DBE4', fontSize: 14, fontWeight: '600', flex: 1 },
  activePillSmall: { backgroundColor: '#0E1A14', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, borderWidth: 1, borderColor: '#1E4D31' },
  activePillSmallTxt: { color: '#4ADE80', fontSize: 11, fontWeight: '800' },

  // ---------- settings screen ----------
  settingsContent: { padding: 18 },
  privacyBanner: { backgroundColor: '#0E1A14', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#1E4D31', marginBottom: 14 },
  privacyBannerTitle: { color: '#4ADE80', fontSize: 13, fontWeight: '800', marginBottom: 4 },
  privacyBannerBody: { color: '#8A93A0', fontSize: 12, lineHeight: 18 },
  eyeToggle: { alignSelf: 'flex-start', backgroundColor: '#13151C', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: '#272B36', marginBottom: 14 },
  eyeToggleText: { color: '#A7AEBB', fontSize: 12, fontWeight: '700' },
  settingsCard: { backgroundColor: '#12141B', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#1E222B', marginBottom: 14 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' },
  sectionLabel: { color: '#8A93A0', fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  freeDayBadge: { backgroundColor: '#0E1A14', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#1E4D31' },
  freeDayBadgeText: { color: '#4ADE80', fontSize: 10, fontWeight: '900' },
  paidBadge: { backgroundColor: '#2A1416', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#5C2424' },
  paidBadgeText: { color: '#FF6B6F', fontSize: 10, fontWeight: '900' },
  universalBadge: { backgroundColor: '#141B2E', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#3D5490' },
  universalBadgeText: { color: '#9BB8FF', fontSize: 10, fontWeight: '900' },
  helperText: { color: '#666D7A', fontSize: 13, marginBottom: 12, lineHeight: 18 },
  keyInput: { backgroundColor: '#0E1017', color: '#F2F4F8', fontSize: 14, padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#272B36', marginBottom: 12 },
  linkButton: { backgroundColor: '#13151C', paddingVertical: 12, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#272B36' },
  linkButtonText: { color: '#6D9BFF', fontSize: 14, fontWeight: '700' },
  contextInput: { backgroundColor: '#0E1017', color: '#F2F4F8', fontSize: 15, minHeight: 120, padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#272B36', textAlignVertical: 'top' },

  // ---------- plugins screen ----------
  pluginHeaderBanner: { backgroundColor: '#12141B', padding: 18, borderRadius: 18, borderWidth: 1, borderColor: '#1E222B', marginBottom: 16 },
  pluginBannerTitle: { color: '#F2F4F8', fontSize: 16, fontWeight: '800', marginBottom: 4 },
  pluginBannerSub: { color: '#8A93A0', fontSize: 13, lineHeight: 18, marginBottom: 12 },
  activePillBadge: { alignSelf: 'flex-start', backgroundColor: '#0E1A14', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: '#1E4D31' },
  activePillText: { color: '#4ADE80', fontSize: 11, fontWeight: '700' },
  pluginCard: { backgroundColor: '#12141B', borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#1E222B' },
  pluginCardConnected: { borderColor: '#1E4D31', backgroundColor: '#0F1512' },
  pluginCardTop: { flexDirection: 'row', alignItems: 'center' },
  pluginIconTile: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#171A22', borderWidth: 1, borderColor: '#272B36', justifyContent: 'center', alignItems: 'center' },
  pluginIcon: { fontSize: 22 },
  pluginName: { color: '#F2F4F8', fontSize: 16, fontWeight: '700' },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  pluginDesc: { color: '#666D7A', fontSize: 12, lineHeight: 16, marginTop: 2 },
  pluginToggleBtn: { backgroundColor: '#171A22', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: '#272B36' },
  pluginToggleBtnActive: { backgroundColor: '#F2F4F8', borderColor: '#F2F4F8' },
  pluginToggleTxt: { color: '#666D7A', fontSize: 11, fontWeight: '800' },
  pluginToggleTxtActive: { color: '#0A0B0F' },
  pluginConfigBox: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#1E222B' },
  pluginInputLabel: { color: '#8A93A0', fontSize: 11, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.8 },
  pluginLinkBtn: { paddingVertical: 4 },
  pluginLinkTxt: { color: '#6D9BFF', fontSize: 13, fontWeight: '600' },

  // ---------- generic modal ----------
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(5,6,10,0.8)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  noticeCard: { backgroundColor: '#101218', width: '100%', maxWidth: 430, borderRadius: 22, padding: 22, borderWidth: 1, borderColor: '#23262F' },
  noticeHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  noticeHeaderOrb: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#141B2E', borderWidth: 1, borderColor: '#3D5490', justifyContent: 'center', alignItems: 'center' },
  noticeHeaderGlyph: { color: '#6D9BFF', fontSize: 16, fontWeight: '700' },
  noticeHeader: { color: '#F2F4F8', fontSize: 19, fontWeight: '800', flex: 1 },
  noticeBody: { color: '#A7AEBB', fontSize: 14, lineHeight: 20, marginBottom: 18 },
  infoRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  infoIconTile: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#171A22', borderWidth: 1, borderColor: '#272B36', justifyContent: 'center', alignItems: 'center' },
  infoIconGlyph: { fontSize: 15 },
  infoItemTitle: { color: '#F2F4F8', fontSize: 13, fontWeight: '700', marginBottom: 3 },
  infoItemBody: { color: '#8A93A0', fontSize: 12, lineHeight: 18 },
  noticeBtnPrimary: { backgroundColor: '#6D9BFF', paddingVertical: 13, borderRadius: 13, alignItems: 'center', marginBottom: 10 },
  noticeBtnPrimaryText: { color: '#0A0E1A', fontSize: 15, fontWeight: '800' },
  noticeBtnSecondary: { backgroundColor: '#13151C', paddingVertical: 13, borderRadius: 13, alignItems: 'center', borderWidth: 1, borderColor: '#272B36', marginBottom: 14 },
  noticeBtnSecondaryText: { color: '#4ADE80', fontSize: 14, fontWeight: '700' },
  checkboxContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  checkboxBox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#4C5260', marginRight: 10, justifyContent: 'center', alignItems: 'center' },
  checkboxChecked: { backgroundColor: '#6D9BFF', borderColor: '#6D9BFF' },
  checkboxCheck: { color: '#0A0E1A', fontSize: 13, fontWeight: '800' },
  checkboxLabel: { color: '#8A93A0', fontSize: 13 },
  noticeDismiss: { alignItems: 'center', paddingVertical: 6 },
  noticeDismissText: { color: '#666D7A', fontSize: 13, fontWeight: '600' },

  // ---------- chat canvas & hero ----------
  chatScrollContent: { padding: 18, paddingBottom: 24 },
  emptyChat: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 24 },
  heroHalo: { width: 96, height: 96, borderRadius: 48, borderWidth: 1, borderColor: '#2B3A5C', justifyContent: 'center', alignItems: 'center', marginBottom: 18 },
  heroOrb: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#141B2E', borderWidth: 1, borderColor: '#3D5490', justifyContent: 'center', alignItems: 'center' },
  emptyLogo: { fontSize: 32, color: '#6D9BFF' },
  heroBrand: { color: '#F2F4F8', fontSize: 36, fontWeight: '900', letterSpacing: -1.2, marginBottom: 6 },
  emptyChatText: { color: '#A7AEBB', fontSize: 16, fontWeight: '500', marginBottom: 16, textAlign: 'center' },
  trustStrip: { alignItems: 'center', backgroundColor: '#0E1017', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: '#1E222B', marginBottom: 14 },
  trustText: { color: '#8FB3FF', fontSize: 12, fontWeight: '700', letterSpacing: 0.3, textAlign: 'center', marginBottom: 3 },
  trustSub: { color: '#666D7A', fontSize: 11, fontWeight: '500', textAlign: 'center' },
  demoBannerWrap: { alignItems: 'center', marginBottom: 18 },
  demoPill: { backgroundColor: '#0E1A14', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#1E4D31', marginBottom: 8 },
  demoPillText: { color: '#4ADE80', fontSize: 13, fontWeight: '800' },
  heroSecondaryCta: { paddingVertical: 4 },
  heroSecondaryCtaText: { color: '#6D9BFF', fontSize: 13, fontWeight: '600' },
  starterGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, width: '100%', maxWidth: 560 },
  starterCard: { backgroundColor: '#12141B', padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#22252E', width: '47%', minWidth: 150 },
  starterIconTile: { width: 30, height: 30, borderRadius: 9, backgroundColor: '#141B2E', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  starterIcon: { color: '#9BB8FF', fontSize: 14, fontWeight: '800' },
  starterTitle: { color: '#F2F4F8', fontSize: 13, fontWeight: '700', marginBottom: 2 },
  starterSub: { color: '#666D7A', fontSize: 11 },
  heroFooterLinks: { flexDirection: 'row', alignItems: 'center', marginTop: 18, gap: 10 },
  footerLinkBtn: { paddingVertical: 4, paddingHorizontal: 6 },
  footerLinkText: { color: '#5B6270', fontSize: 12, fontWeight: '600' },
  footerDot: { color: '#3F4550', fontSize: 12 },

  // ---------- thinking / streaming ----------
  thinkingCard: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#101218', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: '#23262F', marginVertical: 8 },
  thinkingDots: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  thinkingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#6D9BFF' },
  thinkingText: { color: '#9BB8FF', fontSize: 13, fontWeight: '600' },

  // ---------- messages ----------
  userMsgWrap: { alignSelf: 'flex-end', alignItems: 'flex-end', marginVertical: 8, maxWidth: '88%', width: '88%' },
  userMsg: { backgroundColor: '#1C2946', padding: 15, borderRadius: 20, borderBottomRightRadius: 6, borderWidth: 1, borderColor: '#2F4067', maxWidth: '100%', overflow: 'hidden' },
  userMsgText: { color: '#F2F4F8', fontSize: 15, lineHeight: 23, flexShrink: 1, ...(Platform.OS === 'web' ? { overflowWrap: 'anywhere', wordBreak: 'break-word' } : {}) },
  expandBtn: { marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#31405F' },
  expandBtnText: { color: '#8FB3FF', fontSize: 12, fontWeight: '700' },
  editingBubble: { borderColor: '#6D9BFF', backgroundColor: '#16223B' },
  editTrigger: { paddingTop: 5, paddingHorizontal: 6 },
  editTriggerText: { color: '#5B6270', fontSize: 12, fontWeight: '600' },
  editingBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#131B2E', paddingHorizontal: 18, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#253553' },
  editingBannerText: { color: '#8FB3FF', fontSize: 12, fontWeight: '600' },
  editingCancelText: { color: '#F2F4F8', fontSize: 12, fontWeight: '700' },
  aiMsg: { alignSelf: 'stretch', flexDirection: 'row', marginVertical: 10 },
  aiAvatarColumn: { width: 30, alignItems: 'center', paddingTop: 1 },
  aiAvatar: { width: 26, height: 26, borderRadius: 9, backgroundColor: '#141B2E', borderWidth: 1, borderColor: '#3D5490', justifyContent: 'center', alignItems: 'center' },
  aiAvatarGlyph: { color: '#9BB8FF', fontSize: 12, fontWeight: '700' },
  aiMsgBody: { flex: 1, minWidth: 0, paddingHorizontal: 4 },
  msgText: { color: '#DDE2EA', fontSize: 15.5, lineHeight: 25 },
  mdHeading: { color: '#F2F4F8', fontSize: 18, fontWeight: '800', marginTop: 8, marginBottom: 4, letterSpacing: -0.2 },
  mdDivider: { height: 1, backgroundColor: '#1E222B', marginVertical: 12 },
  msgImageThumb: { width: 90, height: 90, borderRadius: 12, marginRight: 8, backgroundColor: '#0E1017' },
  msgActions: { flexDirection: 'row', gap: 14, marginTop: 10 },
  msgActionBtn: { paddingVertical: 2 },
  msgActionTxt: { color: '#5B6270', fontSize: 12, fontWeight: '700' },
  sourcesWrap: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#171B22' },
  sourcesLabel: { color: '#666D7A', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 8 },
  sourcePill: { backgroundColor: '#141B2E', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: '#2A3A5E', maxWidth: 190 },
  sourcePillText: { color: '#8FB3FF', fontSize: 12, fontWeight: '600' },

  // ---------- file & code cards ----------
  fileCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#12141B', borderRadius: 16, padding: 12, marginVertical: 10, borderWidth: 1, borderColor: '#22252E', borderLeftWidth: 4 },
  fileExtBadge: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  fileExtText: { fontSize: 11, fontWeight: '900', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  fileCardName: { color: '#F2F4F8', fontSize: 15, fontWeight: '700', marginBottom: 2 },
  fileCardMeta: { color: '#666D7A', fontSize: 11, fontWeight: '500' },
  fileDlCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#171A22', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#272B36' },
  fileDlIcon: { color: '#F2F4F8', fontSize: 15, fontWeight: 'bold' },
  codeContainer: { backgroundColor: '#0C0E13', borderRadius: 16, borderWidth: 1, borderColor: '#1E222B', marginVertical: 10, overflow: 'hidden' },
  codeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#101218', borderBottomWidth: 1, borderBottomColor: '#171B22' },
  codeLang: { color: '#8A93A0', fontSize: 11, fontWeight: '800', flex: 1, marginRight: 8, letterSpacing: 0.6 },
  copyBtn: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 8, backgroundColor: '#1A1D26', borderWidth: 1, borderColor: '#272B36' },
  saveBtnText: { color: '#6D9BFF', fontSize: 12, fontWeight: '700' },
  copyBtnText: { color: '#A7AEBB', fontSize: 12, fontWeight: '600' },
  codeScroll: { padding: 14 },
  codeText: { color: '#D3D9E3', fontSize: 13.5, lineHeight: 21, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },

  // ---------- preview modal ----------
  previewModalRoot: { flex: 1, backgroundColor: '#07080B', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  previewModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderBottomWidth: 1, borderBottomColor: '#1A1D25', backgroundColor: '#0A0B0F' },
  previewCloseBtn: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#13151C', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#22252E', marginRight: 10 },
  previewCloseTxt: { color: '#F2F4F8', fontSize: 14, fontWeight: 'bold' },
  previewFileTitle: { flex: 1, color: '#F2F4F8', fontSize: 14, fontWeight: '700', marginRight: 10 },
  previewActionBtn: { backgroundColor: '#13151C', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#272B36' },
  previewActionTxt: { color: '#A7AEBB', fontSize: 12, fontWeight: '700' },
  previewActionPrimary: { backgroundColor: '#6D9BFF', borderWidth: 1, borderColor: '#6D9BFF' },
  previewActionPrimaryTxt: { color: '#0A0E1A', fontSize: 12, fontWeight: '800' },
  previewTabBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#0A0B0F', borderBottomWidth: 1, borderBottomColor: '#171B22' },
  previewTabPill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: '#13151C', borderWidth: 1, borderColor: '#272B36' },
  previewTabActive: { backgroundColor: '#4ADE80', borderColor: '#4ADE80' },
  previewTabTxt: { color: '#A7AEBB', fontSize: 12, fontWeight: '700' },
  codeLineRow: { flexDirection: 'row', alignItems: 'flex-start' },
  lineNum: { width: 34, color: '#4C5260', fontSize: 12, lineHeight: 21, textAlign: 'right', paddingRight: 10, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },

  // ---------- composer ----------
  mediaNoticeText: { color: '#F5A623', fontSize: 12, paddingHorizontal: 20, paddingVertical: 6 },
  previewBar: { maxHeight: 78, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: '#0A0B0F', borderTopWidth: 1, borderTopColor: '#1A1D25' },
  previewCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#12141B', borderRadius: 12, padding: 6, marginRight: 10, borderWidth: 1, borderColor: '#22252E' },
  previewThumb: { width: 46, height: 46, borderRadius: 10, marginRight: 8, backgroundColor: '#0E1017' },
  previewLabel: { color: '#A7AEBB', fontSize: 12, fontWeight: '600', marginRight: 8 },
  removeAttBtn: { padding: 4 },
  removeAttText: { color: '#666D7A', fontSize: 14, fontWeight: 'bold' },
  inputOuter: { borderTopWidth: 1, borderTopColor: '#1A1D25', backgroundColor: '#0A0B0F' },
  inputContainer: { flexDirection: 'row', alignItems: 'center', padding: 14, paddingBottom: 18 },
  inputContainerNarrow: { padding: 10, paddingBottom: 12 },
  iconBtn: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#13151C', justifyContent: 'center', alignItems: 'center', marginRight: 6, borderWidth: 1, borderColor: '#22252E', flexShrink: 0, position: 'relative' },
  iconBtnNarrow: { width: 34, height: 34, borderRadius: 12, marginRight: 4 },
  iconBtnOn: { backgroundColor: '#141B2E', borderColor: '#3D5490' },
  webBtnOn: { backgroundColor: '#141B2E', borderColor: '#3D5490' },
  iconBtnDot: { position: 'absolute', top: -3, right: -3, width: 9, height: 9, borderRadius: 5, backgroundColor: '#4ADE80', borderWidth: 1.5, borderColor: '#0A0B0F' },
  iconBtnGlyph: { fontSize: 16 },
  input: { flex: 1, backgroundColor: '#13151C', color: '#F2F4F8', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 22, fontSize: 15.5, borderWidth: 1, borderColor: '#272B36', minWidth: 0, flexShrink: 1 },
  inputNarrow: { paddingHorizontal: 13, paddingVertical: 10, fontSize: 14.5, borderRadius: 18 },
  sendBtn: { marginLeft: 6, backgroundColor: '#6D9BFF', width: 44, height: 44, borderRadius: 15, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  sendBtnNarrow: { marginLeft: 4, width: 40, height: 40, borderRadius: 13 },
  sendBtnIdle: { backgroundColor: '#171A22', borderWidth: 1, borderColor: '#272B36' },
  sendBtnStop: { backgroundColor: '#2A1416', borderWidth: 1, borderColor: '#5C2424' },
  sendBtnEdit: { backgroundColor: '#4ADE80' },
  sendTxt: { fontSize: 22, fontWeight: '800', color: '#0A0E1A' },
  sendTxtStop: { color: '#FF6B6F', fontSize: 14, fontWeight: '800' }
});

// ===== components/RichText =====
const renderFormattedInline = (str, baseStyle) => {
  return str.split(/(\*\*.*?\*\*)/g).map((s, i) => {
    if (s.startsWith('**') && s.endsWith('**') && s.length > 4) {
      return <Text key={i} style={[baseStyle, { fontWeight: '700', color: '#FFF' }]}>{s.slice(2, -2)}</Text>;
    }
    const pieces = s.replace(/\*\*/g, '').split(/(https?:\/\/[^\s<>"'`]+)/g);
    return (
      <Text key={i} style={baseStyle}>
        {pieces.map((piece, j) => {
          if (j % 2 === 0) return piece;
          const url = piece.replace(/[),.;:!?\]]+$/, '');
          return (
            <React.Fragment key={j}>
              <Text style={{ color: '#6D9BFF', textDecorationLine: 'underline' }} onPress={() => Linking.openURL(url)}>{url}</Text>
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
const EmptyHero = ({ onSelectPrompt, onOpenSettings, onOpenInfo, hasKey, demoCredits }) => {
  const pulse = useRef(new Animated.Value(0.6)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const fadeUp = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeUp, { toValue: 1, duration: 520, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 520, useNativeDriver: true }),
      Animated.loop(Animated.parallel([
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 1900, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0.6, duration: 1900, useNativeDriver: true })
        ]),
        Animated.sequence([
          Animated.timing(scale, { toValue: 1.06, duration: 1900, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 1900, useNativeDriver: true })
        ])
      ]))
    ]).start();
  }, []);

  return (
    <Animated.View style={[styles.emptyChat, { opacity: fadeUp, transform: [{ translateY }] }]}>
      <View style={styles.heroHalo}>
        <Animated.View style={[styles.heroOrb, { opacity: pulse, transform: [{ scale }] }]}>
          <Text style={styles.emptyLogo}>✧</Text>
        </Animated.View>
      </View>
      <Text style={styles.heroBrand}>Tessarc</Text>
      <Text style={styles.emptyChatText}>One workspace for every frontier AI.</Text>
      <View style={styles.trustStrip}>
        <Text style={styles.trustText}>Gemini 4 Hydrogen (Free) • Claude • OpenAI • DeepSeek • Llama</Text>
        <Text style={styles.trustSub}>Your keys are saved in this browser, not on a Tessarc server</Text>
      </View>
      {!hasKey && (
        <View style={styles.demoBannerWrap}>
          <View style={styles.demoPill}><Text style={styles.demoPillText}>⚡ Free Demo — {demoCredits} messages left</Text></View>
          <TouchableOpacity style={styles.heroSecondaryCta} onPress={onOpenSettings} activeOpacity={0.8} accessibilityLabel="Connect your own API key">
            <Text style={styles.heroSecondaryCtaText}>Or connect your own free key →</Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.starterGrid}>
        {STARTER_PROMPTS.map((item, idx) => (
          <TouchableOpacity key={idx} style={styles.starterCard} onPress={() => onSelectPrompt(item)} activeOpacity={0.8} accessibilityLabel={`${item.title} starter prompt`}>
            <View style={styles.starterIconTile}><Text style={styles.starterIcon}>{item.icon}</Text></View>
            <Text style={styles.starterTitle}>{item.title}</Text>
            <Text style={styles.starterSub}>{item.sub}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.heroFooterLinks}>
        <TouchableOpacity onPress={onOpenInfo} style={styles.footerLinkBtn} accessibilityLabel="Privacy and formats info"><Text style={styles.footerLinkText}>ⓘ Privacy & Formats</Text></TouchableOpacity>
        <Text style={styles.footerDot}>•</Text>
        <TouchableOpacity onPress={() => Linking.openURL(GITHUB_URL)} style={styles.footerLinkBtn} accessibilityLabel="Open source on GitHub"><Text style={styles.footerLinkText}>Open Source (GitHub) ↗</Text></TouchableOpacity>
      </View>
    </Animated.View>
  );
};

// ===== components/ThinkingIndicator =====
const ThinkingIndicator = ({ statusText, webActive }) => {
  const fadeAnim = useRef(new Animated.Value(0.35)).current;
  const dots = [useRef(new Animated.Value(0.3)).current, useRef(new Animated.Value(0.3)).current, useRef(new Animated.Value(0.3)).current];
  const [stepIdx, setStepIdx] = useState(0);
  const webSteps = ['🌐 Planning smart sub-queries...', '🌐 Searching live web index...', '🌐 Reading top webpages...', '✧ Verifying & synthesizing sources...'];
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }), Animated.timing(fadeAnim, { toValue: 0.35, duration: 600, useNativeDriver: true })])).start();
    dots.forEach((dot, i) => {
      Animated.loop(Animated.sequence([
        Animated.timing(dot, { toValue: 1, duration: 420, delay: i * 160, useNativeDriver: true }),
        Animated.timing(dot, { toValue: 0.3, duration: 420, useNativeDriver: true })
      ])).start();
    });
  }, []);
  useEffect(() => {
    if (!webActive) return;
    const interval = setInterval(() => setStepIdx(i => (i + 1) % webSteps.length), 1400);
    return () => clearInterval(interval);
  }, [webActive]);
  return (
    <View style={styles.thinkingCard}>
      <View style={styles.thinkingDots}>
        {dots.map((d, i) => <Animated.View key={i} style={[styles.thinkingDot, { opacity: d }]} />)}
      </View>
      <Animated.Text style={[styles.thinkingText, { opacity: fadeAnim }]}>{statusText || (webActive ? webSteps[stepIdx] : '✧ Synthesizing...')}</Animated.Text>
    </View>
  );
};

// ===== project =====
// A workspace that outlives any single chat. Files are saved in this browser.
const PROJECT_KEY = '@tessarc_project_v1';
const PROJECT_CONTEXT_LIMIT = 60000; // characters of project code sent with each message

const buildProjectContext = (files) => {
  const names = Object.keys(files).sort();
  if (!names.length) return '';
  let used = 0;
  const included = [], skipped = [];
  names.forEach((name) => {
    const { content } = files[name];
    if (used + content.length > PROJECT_CONTEXT_LIMIT) return skipped.push(name);
    used += content.length;
    included.push(`--- ${name} ---\n${content}\n--- end of ${name} ---`);
  });
  return `\nUSER'S PROJECT FILES (their current saved code):\n${included.join('\n')}`
    + (skipped.length ? `\nNot shown because of size: ${skipped.join(', ')}. Ask the user to paste them if needed.` : '')
    + `\nPROJECT RULE: when you change or create a project file, return the COMPLETE file wrapped in [[[FILE:filename.ext]]] and [[[/FILE]]], keeping the same filename. This overrides the code block rule above. Never return a partial file in that wrapper.`;
};

// Lets a project HTML page run with its own CSS and JS files.
const bundlePreview = (html, files) => {
  const find = (path) => files[path.replace(/^\.?\//, '')]?.content;
  return html
    .replace(/<link\b[^>]*?href=["']([^"']+\.css)["'][^>]*>/gi, (tag, path) => {
      const css = find(path);
      return css === undefined ? tag : `<style>\n${css}\n</style>`;
    })
    .replace(/<script\b([^>]*?)\ssrc=["']([^"']+\.js)["']([^>]*)>\s*<\/script>/gi, (tag, before, path, after) => {
      const js = find(path);
      return js === undefined ? tag : `<script${before}${after}>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`;
    });
};

const pickTextFiles = (onFile, onSkip) => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return onSkip('Importing files works on web only.');
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.onchange = () => Array.from(input.files || []).forEach((file) => {
    if (file.size > 200000) return onSkip(`${file.name} is over 200 KB, so it was not added.`);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      if (text.includes('\u0000')) return onSkip(`${file.name} is not a text file.`);
      onFile(file.name, text);
    };
    reader.readAsText(file);
  });
  input.click();
};

const SaveToProjectButton = ({ filename, content, projectFiles, onSave }) => {
  const current = projectFiles[filename]?.content;
  const label = current === content ? 'In project ✓' : current !== undefined ? 'Update project' : '＋ Project';
  return (
    <TouchableOpacity onPress={(e) => { e?.stopPropagation?.(); onSave(filename, content); }} style={styles.copyBtn} activeOpacity={0.7} accessibilityLabel={`Save ${filename} to project`}>
      <Text style={styles.saveBtnText}>{label}</Text>
    </TouchableOpacity>
  );
};

const ProjectModal = ({ visible, files, shared, notice, onToggleShared, onImport, onOpen, onUndo, onDelete, onClose }) => {
  const [confirming, setConfirming] = useState(null);
  const names = Object.keys(files).sort();
  const button = (label, onPress, a11y) => (
    <TouchableOpacity onPress={onPress} style={styles.copyBtn} activeOpacity={0.7} accessibilityLabel={a11y}>
      <Text style={styles.copyBtnText}>{label}</Text>
    </TouchableOpacity>
  );
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.previewModalRoot}>
        <View style={styles.previewModalHeader}>
          <TouchableOpacity onPress={onClose} style={styles.previewCloseBtn} accessibilityLabel="Close project"><Text style={styles.previewCloseTxt}>✕</Text></TouchableOpacity>
          <Text style={styles.previewFileTitle}>My Project</Text>
          <TouchableOpacity onPress={onImport} style={[styles.previewActionBtn, styles.previewActionPrimary]} accessibilityLabel="Import files">
            <Text style={styles.previewActionPrimaryTxt}>Import ↑</Text>
          </TouchableOpacity>
        </View>
        <ScrollView style={{ flex: 1, padding: 14 }}>
          <TouchableOpacity onPress={onToggleShared} style={styles.checkboxContainer} accessibilityLabel="Let the AI see project files">
            <View style={[styles.checkboxBox, shared && styles.checkboxChecked]}>{shared && <Text style={styles.checkboxCheck}>✓</Text>}</View>
            <Text style={styles.checkboxLabel}>Send these files to the AI with my messages (uses more tokens)</Text>
          </TouchableOpacity>
          {notice ? <Text style={styles.mediaNoticeText}>{notice}</Text> : null}
          {names.length === 0 ? (
            <Text style={styles.emptyHistoryText}>No files yet. Tap “＋ Project” on any code, or import your own.</Text>
          ) : names.map((name) => (
            <View key={name} style={styles.settingsCard}>
              <Text style={styles.fileCardName} numberOfLines={1}>{name}</Text>
              <Text style={styles.fileCardMeta}>{files[name].content.split('\n').length} lines</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {button('Open', () => onOpen(name), `Open project file ${name}`)}
                {button('Download', () => downloadFile(name, files[name].content), `Download project file ${name}`)}
                {files[name].previous !== undefined && button('↶ Undo', () => onUndo(name), `Undo last change to ${name}`)}
                {button(confirming === name ? 'Tap again to delete' : 'Delete', () => {
                  if (confirming !== name) return setConfirming(name);
                  setConfirming(null);
                  onDelete(name);
                }, `Delete project file ${name}`)}
              </View>
            </View>
          ))}
          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

// ===== components/FileCard =====
const FileCard = ({ filename, content, onPreview, projectFiles, onSaveToProject }) => {
  const [saved, setSaved] = useState(false);
  const ext = (filename.split('.').pop() || 'FILE').toUpperCase().slice(0, 4);
  const isWeb = ext === 'HTML' || ext === 'HTM' || ext === 'SVG';
  const lines = content.split('\n').length;
  const kb = Math.max(0.1, (content.length / 1024)).toFixed(1);
  const tint = isWeb
    ? { bar: '#4ADE80', bg: '#0E1A14', border: '#1E4D31', text: '#4ADE80' }
    : { bar: '#6D9BFF', bg: '#141B2E', border: '#3D5490', text: '#6D9BFF' };

  return (
    <TouchableOpacity style={[styles.fileCard, { borderLeftColor: tint.bar }]} onPress={onPreview} activeOpacity={0.8} accessibilityLabel={`Open ${filename}`}>
      <View style={[styles.fileExtBadge, { backgroundColor: tint.bg, borderColor: tint.border }]}>
        <Text style={[styles.fileExtText, { color: tint.text }]}>{ext}</Text>
      </View>
      <View style={{ flex: 1, marginRight: 12, minWidth: 0 }}>
        <Text style={styles.fileCardName} numberOfLines={1}>{filename}</Text>
        <Text style={styles.fileCardMeta}>{lines} lines • {kb} KB • tap to {isWeb ? 'preview & run' : 'view'}</Text>
      </View>
      <SaveToProjectButton filename={filename} content={content} projectFiles={projectFiles} onSave={onSaveToProject} />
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
const CodeBlock = ({ code, filename, language, projectFiles, onSaveToProject }) => {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <View style={styles.codeContainer}>
      <View style={styles.codeHeader}>
        <Text style={styles.codeLang} numberOfLines={1}>{language || 'code'}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <SaveToProjectButton filename={filename} content={code} projectFiles={projectFiles} onSave={onSaveToProject} />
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
const MessageItem = memo(({ item, index, isEditing, showEditBtn, canRetry, onStartEdit, onRetry, onOpenPreview, projectFiles, onSaveToProject }) => {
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
              return <FileCard key={i} filename={fname} content={fcode} onPreview={() => onOpenPreview(fname, fcode)} projectFiles={projectFiles} onSaveToProject={onSaveToProject} />;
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
              return <FileCard key={i} filename={filename} content={code} onPreview={() => onOpenPreview(filename, code)} projectFiles={projectFiles} onSaveToProject={onSaveToProject} />;
            }
            return <CodeBlock key={i} code={code} filename={filename} language={lang} projectFiles={projectFiles} onSaveToProject={onSaveToProject} />;
          }
          return part.trim() ? <View key={i}>{renderRichText(part)}</View> : null;
        })}
        {item.sources?.length > 0 && (
          <View style={styles.sourcesWrap}>
            <Text style={styles.sourcesLabel}>VISITED SOURCES</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {item.sources.map((s, idx) => (
                <TouchableOpacity key={idx} style={styles.sourcePill} onPress={() => Linking.openURL(s.url)} activeOpacity={0.7} accessibilityLabel={`Open source ${s.domain}`}>
                  <Text style={styles.sourcePillText} numberOfLines={1}>🌐 {s.domain} ↗</Text>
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
      <StatusBar barStyle="light-content" backgroundColor="#0A0B0F" />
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
          <Text style={styles.pluginBannerSub}>Plug your developer platforms directly into Tessarc. Tokens are saved in your browser and sent only to that service when you ask.</Text>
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
                    <View style={[styles.statusDot, { backgroundColor: isConnected ? '#4ADE80' : '#393C46' }]} />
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
                    placeholderTextColor="#5A6170"
                    autoCapitalize="none"
                    autoCorrect={false}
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
  userContext, handleContextChange
}) => {
  return (
    <SafeAreaView style={containerStyle}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0B0F" />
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
          <Text style={styles.privacyBannerBody}>Your API keys and chat history are saved in your browser's localStorage, not on a Tessarc server. With your own key, chats go from your device to Google, Anthropic, or OpenRouter. Without a key, demo messages pass through Tessarc's server to Google. Web search and pasted links go through third-party services such as r.jina.ai (or Tavily).</Text>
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
          <TextInput style={styles.keyInput} value={geminiKey} onChangeText={handleGeminiKeyChange} placeholder="AIza... or AQ..." placeholderTextColor="#5A6170" autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKeys} />
          <TouchableOpacity style={styles.linkButton} onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} activeOpacity={0.7} accessibilityLabel="Get free Google Gemini key">
            <Text style={[styles.linkButtonText, { color: '#4ADE80' }]}>Get Free Google Gemini Key ↗</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.settingsCard}>
          <View style={styles.badgeRow}>
            <Text style={styles.sectionLabel}>OPENROUTER API KEY</Text>
            <View style={styles.universalBadge}><Text style={styles.universalBadgeText}>UNIVERSAL</Text></View>
          </View>
          <Text style={styles.helperText}>Required for GPT, DeepSeek, Llama, Qwen, and OpenRouter free models.</Text>
          <TextInput style={styles.keyInput} value={apiKey} onChangeText={handleApiKeyChange} placeholder="sk-or-v1-..." placeholderTextColor="#5A6170" autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKeys} />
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
          <TextInput style={styles.keyInput} value={anthropicKey} onChangeText={handleAnthropicKeyChange} placeholder="sk-ant-..." placeholderTextColor="#5A6170" autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKeys} />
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
          <TextInput style={styles.keyInput} value={tavilyKey} onChangeText={handleTavilyKeyChange} placeholder="tvly-..." placeholderTextColor="#5A6170" autoCapitalize="none" autoCorrect={false} secureTextEntry={!showKeys} />
          <TouchableOpacity style={styles.linkButton} onPress={() => Linking.openURL('https://app.tavily.com/home')} activeOpacity={0.7} accessibilityLabel="Get optional free Tavily key">
            <Text style={styles.linkButtonText}>Get Optional Free Tavily Key ↗</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionLabel}>CUSTOM INSTRUCTIONS</Text>
          <Text style={styles.helperText}>Tell Tessarc how to behave — tone, language, level of detail. Applies to every reply.</Text>
          <TextInput style={styles.contextInput} value={userContext} onChangeText={handleContextChange} multiline placeholder="e.g., Explain things simply..." placeholderTextColor="#5A6170" />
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
  const [selectedModel, setSelectedModel] = useState(DEFAULT_PROVIDERS[0].models[0]);

  const [previewFile, setPreviewFile] = useState(null);
  const [projectFiles, setProjectFiles] = useState({});
  const [projectShared, setProjectShared] = useState(true);
  const [showProject, setShowProject] = useState(false);
  const [projectNotice, setProjectNotice] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const stored = JSON.parse(await AsyncStorage.getItem(PROJECT_KEY));
        if (stored?.files) { setProjectFiles(stored.files); setProjectShared(stored.shared !== false); }
      } catch (e) {}
    })();
  }, []);

  const storeProject = async (files, shared) => {
    try {
      await AsyncStorage.setItem(PROJECT_KEY, JSON.stringify({ files, shared }));
      setProjectNotice('');
    } catch (e) {
      setProjectNotice('Browser storage is full. Download your files, then delete some chats.');
    }
  };
  // Functional update so that importing several files at once keeps all of them.
  const changeProject = (change) => {
    setProjectFiles(current => {
      const next = change(current);
      storeProject(next, projectShared);
      return next;
    });
  };
  const saveToProject = (name, content) => changeProject(files => {
    if (files[name]?.content === content) return files;
    return { ...files, [name]: { content, previous: files[name]?.content } };
  });
  const undoProjectFile = (name) => changeProject(files => ({ ...files, [name]: { content: files[name].previous } }));
  const deleteProjectFile = (name) => changeProject(files => { const next = { ...files }; delete next[name]; return next; });
  const toggleProjectShared = () => { setProjectShared(!projectShared); storeProject(projectFiles, !projectShared); };
  const [previewTab, setPreviewTab] = useState('code');
  const [previewCopied, setPreviewCopied] = useState(false);

  const [attachments, setAttachments] = useState([]);
  const [mediaNotice, setMediaNotice] = useState('');
  const [showNoticeModal, setShowNoticeModal] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  const scrollRef = useRef(null);
  const abortRef = useRef(null);
  const runRef = useRef(0);            // id of the reply that is allowed to update the screen
  const latestRunByChat = useRef({});  // stops an old reply overwriting a newer one in the same chat
  const deletedChats = useRef(new Set());
  const streamAccumRef = useRef('');
  const lastUiFlushRef = useRef(0);
  const slideAnim = useRef(new Animated.Value(-350)).current;
  const sheetY = useRef(new Animated.Value(500)).current;
  const sheetFade = useRef(new Animated.Value(0)).current;
  const listFade = useRef(new Animated.Value(1)).current;

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isNarrow = windowWidth < 480;
  const containerStyle = [
    styles.container,
    Platform.OS === 'web' && {
      // Force the app to use the exact viewport height on mobile browsers,
      // preventing the whole page from scrolling instead of the chat area.
      height: windowHeight,
      maxHeight: windowHeight,
      overflow: 'hidden'
    }
  ];

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = 'Tessarc — Multi-Model AI Workspace';
    }
    (async () => {
      try {
        const storedKey = await AsyncStorage.getItem('@council_api_key_v1');
        if (storedKey) setApiKey(storedKey);
        const storedGemini = await AsyncStorage.getItem('@council_gemini_key_v1');
        if (storedGemini) setGeminiKey(storedGemini);
        const storedAnthropic = await AsyncStorage.getItem('@council_anthropic_key_v1');
        if (storedAnthropic) setAnthropicKey(storedAnthropic);
        const storedTavily = await AsyncStorage.getItem('@tessarc_tavily_key_v1');
        if (storedTavily) setTavilyKey(storedTavily);
        const storedChats = await AsyncStorage.getItem('@council_chats_v1');
        if (storedChats) setSavedChats(JSON.parse(storedChats));
        const storedContext = await AsyncStorage.getItem('@council_context_v1');
        if (storedContext) setUserContext(storedContext);

        const storedPlugins = await AsyncStorage.getItem('@tessarc_plugins_v1');
        if (storedPlugins) setPlugins(JSON.parse(storedPlugins));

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
      .then(r => r.json())
      .then(json => {
        if (!Array.isArray(json?.data)) return;
        const isFree = (m) => Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0;
        const formatted = json.data
          .filter(m => m?.id && !m.id.includes(':batch') && !m.id.startsWith('~'))
          .map((m) => ({
            id: m.id,
            name: (m.name || m.id).replace(/^(Google|OpenAI|Anthropic|Meta|DeepSeek|Qwen|Mistral):\s*/i, '').replace(/\s*\(free\)/i, ''),
            isVision: Array.isArray(m.architecture?.input_modalities) ? m.architecture.input_modalities.includes('image') : false,
            free: isFree(m)
          }));
        setAllLiveModels(formatted);

        const freeModels = [
          { id: 'openrouter/free', name: 'Auto-Router (Fast)', isVision: true, free: true },
          ...formatted.filter(m => m.free && m.id !== 'openrouter/free').slice(0, 20)
        ];

        const pinnedGoogle = [
          { id: 'google/gemini-4-hydrogen', name: 'Gemini 4 Hydrogen (Free • Smartest)', isVision: true, free: true },
          { id: 'google/gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite (500/Day Free)', isVision: true, free: true },
          { id: 'google/gemini-3.8-flash', name: 'Gemini 3.8 Flash (Deep Think)', isVision: true, free: true },
          { id: 'google/gemini-3.6-flash', name: 'Gemini 3.6 Flash (Free)', isVision: true, free: true }
        ];
        const pinnedIds = new Set(pinnedGoogle.map(m => m.id));
        const extraGoogle = formatted
          .filter(m => !pinnedIds.has(m.id) && (m.id.startsWith('google/') || m.name.toLowerCase().includes('gemini') || m.name.toLowerCase().includes('hydrogen')) && !m.id.includes('2.0') && !m.id.includes('1.5'))
          .slice(0, 10);

        const pick = (fn) => formatted.filter(fn).slice(0, 10);
        const liveProviders = [
          { id: 'google', name: 'Google & Gemini (Free)', models: [...pinnedGoogle, ...extraGoogle] },
          { id: 'free_tier', name: '🌟 OpenRouter Free', models: freeModels },
          { id: 'openai', name: 'OpenAI', models: pick(m => m.id.startsWith('openai/')) },
          { id: 'anthropic', name: 'Claude (Paid)', models: pick(m => m.id.startsWith('anthropic/')) },
          { id: 'deepseek', name: 'DeepSeek', models: pick(m => m.id.startsWith('deepseek/')) },
          { id: 'meta', name: 'Meta', models: pick(m => m.id.startsWith('meta-llama/')) },
          { id: 'alibaba', name: 'Qwen', models: pick(m => m.id.startsWith('qwen/')) }
        ].filter(p => p.models.length > 0);
        if (liveProviders.length > 0) { setProviders(liveProviders); setIsLiveSynced(true); }
      })
      .catch(() => {});
  }, []);


  // --- v2 interface polish: web-only global CSS (scrollbars, selection, tap highlight, cursor) ---
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const STYLE_ID = 'tessarc-web-polish';
    if (document.getElementById(STYLE_ID)) return;
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = [
      'html, body { background: #0A0B0F; overscroll-behavior: none; }',
      '* { -webkit-tap-highlight-color: transparent; }',
      '::selection { background: rgba(109,155,255,0.35); }',
      '::-webkit-scrollbar { width: 10px; height: 10px; }',
      '::-webkit-scrollbar-track { background: transparent; }',
      '::-webkit-scrollbar-thumb { background: #20232E; border-radius: 8px; border: 2px solid #0A0B0F; }',
      '::-webkit-scrollbar-thumb:hover { background: #2C3040; }',
      'button, [role="button"] { cursor: pointer; }',
      'input, textarea { outline: none; }'
    ].join('\n');
    document.head.appendChild(el);
  }, []);

  // Toggle for masked API key fields on the Settings screen
  const [showKeys, setShowKeys] = useState(false);

  const handleApiKeyChange = async (key) => { setApiKey(key); try { await AsyncStorage.setItem('@council_api_key_v1', key.trim()); } catch (e) {} };
  const handleGeminiKeyChange = async (key) => { setGeminiKey(key); try { await AsyncStorage.setItem('@council_gemini_key_v1', key.trim()); } catch (e) {} };
  const handleAnthropicKeyChange = async (key) => { setAnthropicKey(key); try { await AsyncStorage.setItem('@council_anthropic_key_v1', key.trim()); } catch (e) {} };
  const handleTavilyKeyChange = async (key) => { setTavilyKey(key); try { await AsyncStorage.setItem('@tessarc_tavily_key_v1', key.trim()); } catch (e) {} };
  const handleContextChange = async (text) => { setUserContext(text); try { await AsyncStorage.setItem('@council_context_v1', text); } catch (e) {} };

  const toggleDontShowAgain = async () => {
    const next = !dontShowAgain;
    setDontShowAgain(next);
    try { await AsyncStorage.setItem('@council_hide_api_notice', next ? 'true' : 'false'); } catch (e) {}
  };

  const updatePlugin = async (id, patch) => {
    setPlugins(prev => {
      const next = { ...prev, [id]: { ...(prev[id] || {}), ...patch } };
      AsyncStorage.setItem('@tessarc_plugins_v1', JSON.stringify(next)).catch(() => {});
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
  const handleSelectStarter = (item) => { setInputText(item.prompt); if (item.web) setWebSearchOn(true); };

  const stopGeneration = () => {
    if (abortRef.current) abortRef.current.abort();
    setIsLoading(false);
    setThinkingStatus('');
  };

  const handlePickMedia = () => {
    setMediaNotice('');
    if (typeof document === 'undefined') { setMediaNotice('⚠️ Media attachments work on tessarc.vercel.app web.'); return; }
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*,video/*';
    input.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        if (file.type.startsWith('image/')) {
          setMediaNotice('Compressing image...');
          const compressed = await compressImage(file);
          setAttachments(prev => [...prev, { type: 'image', preview: compressed, frames: [compressed], label: 'Photo' }]);
          setMediaNotice('');
        } else if (file.type.startsWith('video/')) {
          setMediaNotice('Extracting frames (70s max)...');
          const { frames, duration } = await processVideo(file);
          setAttachments(prev => [...prev, { type: 'video', preview: frames[0], frames, label: `🎬 ${duration}s` }]);
          setMediaNotice('');
        } else { setMediaNotice('⚠️ Select an image or video.'); }
      } catch (err) { setMediaNotice(`⚠️ ${err.message}`); }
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

    const { isGeminiModel, isClaudeModel, useDirectGemini, useDirectClaude } = routeFor(selectedModel.id, { geminiKey, anthropicKey });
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

    // Each run keeps its own stream buffer so two replies can never mix.
    let streamText = '';
    let lastFlush = 0;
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
      selectedModel, apiKey, geminiKey, anthropicKey, userContext, plugins, isDemoMode, wantsLinks,
      chatHistory, allFrames, urlContextText, controller, resetWatchdog, resetStream, pushChunk,
      getStreamText: () => streamText, setThinkingStatus: showStatus, spendDemoCredit,
      projectContext: projectShared ? buildProjectContext(projectFiles) : ''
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
        // After switching chats, always keep the sent message in the chat it came from.
        if (partial || !isCurrent()) saveReply(stoppedHistory);
      } else {
        const tip = allFrames.length > 0 ? '\n\n💡 Tip: Ensure your selected model supports Vision (👁).' : '';
        const failedHistory = [...chatHistory, { role: 'assistant', content: `⚠️ Error: ${e.message}${tip}` }];
        if (isCurrent()) setMessages(failedHistory);
        else saveReply(failedHistory);
      }
    } finally {
      clearTimeout(timeoutId);
      if (isCurrent()) {
        abortRef.current = null;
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
      <StatusBar barStyle="light-content" backgroundColor="#0A0B0F" />
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <TouchableOpacity onPress={openMenu} style={styles.headerActionBtn} activeOpacity={0.7} accessibilityLabel="Open menu">
            <Text style={styles.headerActionGlyph}>☰</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={openModelSheet} style={styles.modelBtn} activeOpacity={0.8} accessibilityLabel="Change model">
            <View style={[styles.liveDot, { backgroundColor: selectedModel.free ? '#4ADE80' : '#6D9BFF' }]} />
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
                <Text style={styles.infoItemBody}>Keys, chat logs and project files are saved in your browser. Project files are sent to your AI provider when sharing is on. With your own key, chats go to Google, Anthropic, or OpenRouter. Demo messages pass through Tessarc's server, and web search and pasted links use third-party services such as r.jina.ai.</Text>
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
              <Text style={[styles.noticeBtnSecondaryText, { color: '#6D9BFF' }]}>Inspect Source Code on GitHub ↗</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.noticeBtnPrimary} onPress={() => setShowInfoModal(false)} activeOpacity={0.8} accessibilityLabel="Close About Tessarc modal">
              <Text style={styles.noticeBtnPrimaryText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ProjectModal
        visible={showProject} files={projectFiles} shared={projectShared} notice={projectNotice}
        onToggleShared={toggleProjectShared}
        onImport={() => pickTextFiles(saveToProject, setProjectNotice)}
        onOpen={(name) => { setShowProject(false); openFilePreview(name, projectFiles[name].content); }}
        onUndo={undoProjectFile} onDelete={deleteProjectFile} onClose={() => setShowProject(false)}
      />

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
                <Text style={[styles.previewTabTxt, previewTab === 'run' && { color: '#07130C' }]}>▶ Live Preview</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setPreviewTab('code')} style={[styles.previewTabPill, previewTab === 'code' && styles.previewTabActive]} accessibilityLabel="View code">
                <Text style={[styles.previewTabTxt, previewTab === 'code' && { color: '#07130C' }]}>{'</>'} Code</Text>
              </TouchableOpacity>
            </View>
          )}
          {previewFile && previewTab === 'run' && previewFile.isWeb && Platform.OS === 'web' ? (
            <View style={{ flex: 1, padding: 12 }}>
              {React.createElement('iframe', {
                srcDoc: bundlePreview(previewFile.content, projectFiles),
                sandbox: 'allow-scripts allow-forms',
                style: { width: '100%', height: '100%', border: 'none', borderRadius: 16, backgroundColor: '#fff' }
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
            <Text style={styles.noticeBody}>Add a free Google Gemini key (for Gemini 4 Hydrogen & Flash-Lite) or an OpenRouter key in Settings. Your keys are saved in your browser.</Text>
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
            <TextInput style={styles.sheetSearchInput} value={modelSearch} onChangeText={setModelSearch} placeholder="Search all models (hydrogen, gemini, claude)..." placeholderTextColor="#5A6170" autoCapitalize="none" />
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
                        <Text style={styles.modelCardSub} numberOfLines={1}>{m.id}</Text>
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

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, minHeight: 0 }}>
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1, minHeight: 0 }}
          contentContainerStyle={[
            styles.chatScrollContent,
            styles.desktopCenter,
            messages.length === 0 && !isLoading && { flexGrow: 1, justifyContent: 'center' }
          ]}
          onContentSizeChange={() => {
            if (!isLoading && messages.length > 0) scrollRef.current?.scrollToEnd({ animated: false });
          }}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 && !isLoading ? (
            <EmptyHero onSelectPrompt={handleSelectStarter} onOpenSettings={() => setCurrentScreen('settings')} onOpenInfo={() => setShowInfoModal(true)} hasKey={hasAnyKey} demoCredits={demoCredits} />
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
                projectFiles={projectFiles}
                onSaveToProject={saveToProject}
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
              </View>
            </View>
          ) : (
            <ThinkingIndicator statusText={thinkingStatus} webActive={webSearchOn} />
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

        <TouchableOpacity onPress={() => setShowProject(true)} style={[styles.editingBanner, styles.desktopCenter]} activeOpacity={0.7} accessibilityLabel="Open project">
          <Text style={styles.editingBannerText} numberOfLines={1}>
            🗂 My Project • {Object.keys(projectFiles).length} files{!hasAnyKey ? ' • add a key so the AI can read them' : projectShared ? '' : ' • hidden from AI'}
          </Text>
          <Text style={styles.editingBannerText}>Open ›</Text>
        </TouchableOpacity>

        <View style={styles.inputOuter}>
          <View style={[styles.inputContainer, isNarrow && styles.inputContainerNarrow, styles.desktopCenter]}>
            <TouchableOpacity style={[styles.iconBtn, isNarrow && styles.iconBtnNarrow]} onPress={handlePickMedia} activeOpacity={0.7} accessibilityLabel="Attach image or video">
              <Text style={styles.iconBtnGlyph}>📎</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.iconBtn, isNarrow && styles.iconBtnNarrow, activePluginsCount > 0 && styles.iconBtnOn]} onPress={() => setCurrentScreen('plugins')} activeOpacity={0.7} accessibilityLabel="Open plugins">
              <Text style={styles.iconBtnGlyph}>🔌</Text>
              {activePluginsCount > 0 && <View style={styles.iconBtnDot} />}
            </TouchableOpacity>
            <TouchableOpacity style={[styles.iconBtn, isNarrow && styles.iconBtnNarrow, webSearchOn && styles.webBtnOn]} onPress={() => setWebSearchOn(!webSearchOn)} activeOpacity={0.7} accessibilityLabel="Toggle web search">
              <Text style={styles.iconBtnGlyph}>🌐</Text>
              {webSearchOn && <View style={styles.iconBtnDot} />}
            </TouchableOpacity>
            <TextInput style={[styles.input, isNarrow && styles.inputNarrow]} value={inputText} onChangeText={setInputText} placeholder={editingIndex !== null ? 'Edit your message...' : (hasAnyKey ? 'Ask Tessarc anything...' : `Demo Mode (${demoCredits} left) • Ask anything...`)} placeholderTextColor="#5A6170" onSubmitEditing={() => sendMessage()} blurOnSubmit={false} returnKeyType="send" />
            {isLoading ? (
              <TouchableOpacity style={[styles.sendBtn, isNarrow && styles.sendBtnNarrow, styles.sendBtnStop]} onPress={stopGeneration} activeOpacity={0.8} accessibilityLabel="Stop generation">
                <Text style={styles.sendTxtStop}>■</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={[styles.sendBtn, isNarrow && styles.sendBtnNarrow, !canSend && styles.sendBtnIdle, editingIndex !== null && styles.sendBtnEdit]} onPress={() => sendMessage()} disabled={!canSend} activeOpacity={0.8} accessibilityLabel={editingIndex !== null ? 'Send edited message' : 'Send message'}>
                <Text style={[styles.sendTxt, { color: editingIndex !== null ? '#07130C' : (canSend ? '#0A0E1A' : '#5B6270') }]}>{editingIndex !== null ? '✓' : '↑'}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
