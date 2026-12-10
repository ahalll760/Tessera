# Tessarc

**One workspace for multiple AI providers.** Tessarc is a local-first AI workbench for web and mobile, built with Expo and React Native. Choose Auto, Build, or Research mode; bring your own provider key; then turn a prompt into source-backed answers or previewable code artifacts.

**Live app:** [tessarc.vercel.app](https://tessarc.vercel.app/)

## Features

- **Multiple AI providers:** Use Google Gemini, Anthropic Claude, or OpenRouter. Available models depend on provider availability and your API key.
- **Agent modes:** Auto selects tools when useful, Build steers models toward complete, preview-ready implementations, and Research runs live web search with source-backed synthesis. A live activity card shows the current task step.
- **Bring your own keys:** Configure provider keys in Settings. Direct provider requests are made from the app to the selected provider.
- **Web search and links:** Search current information, open pasted links for context, and view source links in chat. Some search and page-reading features use third-party services.
- **File creation and preview:** Generate and download files, including HTML, CSV, Python, Lua, JavaScript, and Markdown. HTML files can be previewed in a sandboxed frame on the web.
- **Developer integrations:** Connect GitHub, Vercel, Supabase, and Figma using your own tokens.
- **Responsive interface:** Use the app on web and through Expo on mobile.

## Run locally

### Requirements

- Node.js (LTS recommended)
- npm

### Install and start Expo

```bash
npm install
npm start
```

Use the Expo CLI prompts to open the app in a browser, simulator, or Expo Go. To export a web build:

```bash
npm run build
```

The Expo web export is written to `dist/`.

Run the unit tests and full test-plus-build check with:

```bash
npm test
npm run check
```

## Demo API and deployment

The optional server-backed demo chat is implemented as a Vercel Function at `api/demo.js`. To enable it in a Vercel deployment, configure this environment variable in the Vercel project settings:

```text
DEMO_GEMINI_KEY=your-gemini-api-key
```

The demo endpoint has per-IP and daily request limits. For limits shared reliably across serverless instances, configure an Upstash Redis REST URL and token using either supported pair:

```text
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
```

or

```text
KV_REST_API_URL=...
KV_REST_API_TOKEN=...
```

Without a Redis/KV configuration, the endpoint falls back to in-memory counters; those counters are not shared across instances and may reset when an instance restarts. Do not treat that fallback as production-grade abuse protection.

For deployment, connect the repository to Vercel and use the web build output (`dist`) as the static output. The Vercel Function in `api/` also needs to be deployed for the hosted demo endpoint to work.

## Privacy and API keys

Tessarc stores chat history and settings locally using AsyncStorage. Provider keys and plugin tokens use the operating system's secure storage on iOS and Android. On web, credentials are stored in browser storage and are **not encrypted by Tessarc**; anyone with access to that browser profile may be able to access them.

- With your own provider key, chat requests go from the app directly to the selected AI provider.
- Demo-mode chat requests go through Tessarc's `/api/demo` endpoint and are sent to Google Gemini.
- Web search, URL reading, weather, and connected integrations can contact third-party services or the service you connect. Review what you send before using them.

Avoid storing credentials on shared devices, and revoke any key or token you no longer use.

## License

MIT.
