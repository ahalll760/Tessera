// ===== api/http =====
const toAnthropicModelId = (id) => id.replace(/^anthropic\//, '').split(':')[0].replace(/\./g, '-');
const WMO = { 0:'Clear sky', 1:'Mainly clear', 2:'Partly cloudy', 3:'Overcast', 45:'Foggy', 48:'Foggy', 51:'Light drizzle', 53:'Drizzle', 61:'Light rain', 63:'Rain', 65:'Heavy rain', 71:'Light snow', 73:'Snow', 80:'Rain showers', 95:'Thunderstorm' };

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


module.exports = { fetchUrlContent, readSSE, fetchLiveWeather, fetchSmartWebSearch, executeDeveloperPlugin, toAnthropicModelId };
