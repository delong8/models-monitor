# AGENTS.md

## Project
Electron desktop app for configuring LLM providers over OpenAI Chat Completions (`/chat/completions`), OpenAI Responses (`/responses`) or Anthropic Messages (`/messages`), testing models, and configuring / calling MCP servers. The Electron main process embeds a Fastify 5 API; the UI is React 19 + Vite. TypeScript throughout, packaged with electron-builder. `README.md` is the user-facing source of truth for features, protocols, API, and data layout.

## Agent output
- Use English for both `thinking` and `response` in every session on this repository; do not switch languages mid-session.

## Commands
- `pnpm install`
- `pnpm dev` — starts Fastify (`8787`), Vite (`5173`), then opens Electron against the Vite dev URL; `concurrently -k` means quitting Electron also stops the API/Vite processes
- `pnpm dev:browser` — Fastify + Vite only; open http://127.0.0.1:5173
- `pnpm dev:api`, `pnpm dev:web` — one side only
- `pnpm typecheck` — Node (main/server) + renderer TypeScript
- `pnpm build` — clean `dist/`, compile `src/main` + `src/server`, build renderer
- `pnpm start` — run Electron against the built renderer; `pnpm start:server` runs the Fastify server alone
- `pnpm dist:mac` — unsigned arm64 DMG in `release/`
- `pnpm dist:win` — unsigned x64 portable ZIP in `release/`
- `pnpm dist:win:installer` — NSIS installer; on Apple Silicon requires Rosetta 2
- `pnpm pack` — unpacked app for local packaging checks (keeps intermediates)
- `pnpm clean:release` — remove intermediates and keep only final `.dmg` / `.exe` / `.zip` artifacts
- `pnpm mock` — mock OpenAI/Anthropic provider at `http://127.0.0.1:4010/v1`
- No lint or automated tests; verify with typecheck/build, the mock provider, and a real launch.

## Layout
- `src/main/index.ts` — Electron main: single instance, BrowserWindow, embedded Fastify, shutdown, security policy, theme and language settings
- `src/main/preload.cts` — sandboxed preload exposing only the theme and language bridge via `contextBridge`
- `src/server/` — Fastify API, JSON store, LLM clients, model inference/probes, MCP client, pi agent runner
- `src/renderer/` — React/Vite UI; `App.tsx` is the state hub, `components/` panels/drawers/modals, `theme.ts` theme state, `i18n.tsx` / `messages.ts` language state and zh/en copy, `public/theme-init.js` pre-paint theme, `styles.css` themed CSS variables
- `build/` — app icons (`icon.icns`, `icon.ico`, `icon.png`)
- `electron-builder.yml` — packaging targets, extra resources, NSIS/DMG options
- `scripts/mock-provider.mjs` — local provider mock
- `scripts/clean-release.mjs` — prune `release/` to final installers after packaging
- Runtime data: dev/server mode uses `data/`; packaged app uses Electron `userData` + `/data`
- Build output: `dist/main`, `dist/server`, `dist/renderer`; packaged artifacts: `release/`

## Architecture / conventions
- Development: Electron loads Vite via `ELECTRON_DEV_URL`; the API runs as a separate tsx process. Production: Electron starts Fastify on an ephemeral `127.0.0.1` port and loads that URL; no external server is required.
- Packaged renderer assets are copied to `resources/renderer` via electron-builder `extraResources`. `src/main/index.ts` resolves `process.resourcesPath/renderer`; do not try to serve them from inside `app.asar`.
- Electron security: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, DevTools disabled when packaged, external navigation denied; keep it that way. CSP/security headers are set by Fastify static handling in `src/server/app.ts`. The preload may expose only the narrow theme and language APIs.
- Themes: three preferences (`light`, `dark` black-gold, `system`), stored in Electron `userData/settings.json` via IPC and in browser `localStorage`. Apply via `document.documentElement.dataset.theme`; `src/renderer/styles.css` owns both palettes as CSS variables. Do not hardcode new UI colors outside the theme variables (the only intentional literals are theme-preview swatches). Keep `theme-init.js` in sync with `theme.ts`, and update `nativeTheme.themeSource` when the preference changes.
- Language: three preferences (`zh-CN`, `en`, `system`), stored alongside theme; browser requests send `Accept-Language` and the server localizes diagnostics with `src/server/i18n.ts`. All user-visible copy goes through `src/renderer/messages.ts` or `src/server/i18n.ts`; keep the two locales aligned.
- Vite dev proxy must match `^/api/` (not `/api`): renderer files live at the root (`/api.ts`), and a bare `/api` proxy would intercept the UI module request.
- Server is strict ESM (`module: NodeNext`): relative imports must end in `.js`, even from `.ts`. Renderer uses Vite/Bundler resolution and no extensions.
- Keep `tsx` for development and TypeScript 5.9; do not switch to Node native TS execution (it will not rewrite `.js` imports to `.ts`).
- Fastify's error handler must be registered before routes; Fastify snapshots it per route.
- Provider `kind` is `openai` (`/chat/completions`), `openai-responses` (`/responses`) or `anthropic` (`/messages`). Keep protocol-specific request bodies, response parsers, auth headers and probes in `src/server/llm/client.ts` / `src/server/models/probes.ts`; do not leak Responses-only fields (`input`, `max_output_tokens`, `text.format`, `reasoning.effort`) into the Chat Completions path. Model listing is `GET /models` for all three.
- Provider keys never leave the server: return `PublicProvider` (`apiKeyMasked`, `hasApiKey`) and mask secrets in history. MCP config headers/env are returned for editing, but mask `authorization` / `api-key` / `token` / `cookie` in stored call records. Never log request bodies.
- Providers and models are separate records. Tests/manual additions/imports create model records. Provider traffic is stored in `history`; MCP calls in `mcpHistory`.
- Model identification precedence is **upstream metadata > built-in catalog > name rules**. The curated catalog lives in `src/server/models/catalog.ts`; add standard model names there (with aliases/patterns, chat/JSON/vision, thinking, limits, config notes) rather than hardcoding new `MODEL_KNOWLEDGE` entries where possible. `lookupModelCatalog` normalizes vendor prefixes, Ollama tags, date snapshots and `-latest`; `GET /api/model-catalog?q=` exposes the same lookup. Catalog values are reference data and are labeled 「内置目录」 in the UI.
- Store version is 6 (`providers`, `models`, `history`, `mcpServers`, `mcpHistory`, `piAgent`; `piAgent` also carries `systemPrompt` and `macroPrompts`). Bump the version and add an `open()` migration for schema changes. Cap raw response bodies at 256 KB. `ProviderStore.persist()` serializes writes with unique temp files; preserve that to avoid concurrent rename races.
- MCP stdio tests execute the configured command only on explicit user action; HTTP tests send configured headers to the configured URL. SSE tests use the legacy HTTP+SSE flow: GET the configured URL, read the endpoint event, then POST JSON-RPC messages to that endpoint and read responses from the event stream.
- UI supports Chinese and English (default Chinese), themed (light / black-gold dark / system, default dark), three columns: sidebar Providers/MCP; Provider mode = models + request history; MCP mode = selected service info/test form + call history. Reuse existing CSS variables/classes; no router/state library.
- The Providers/MCP tab branches in `App.tsx` keep explicit keys (`models`, `history`, `mcp:<id>`, `mcp-history:<id>`). Both sides must stay keyed so a tab switch replaces the grid cell instead of leaving the previous panel mounted.
- `dist:mac`, `dist:win`, and `dist:win:installer` run `clean:release` automatically; keep `release/` limited to final installer artifacts. Intermediate app dirs, blockmaps, and `builder-debug.yml` are disposable.
- Packaged artifacts are unsigned. Mac target is arm64; Windows portable target is x64. Keep `identity: null` unless signing credentials are intentionally added.
- pnpm 12 build approvals use `allowBuilds` (esbuild, electron, electron-winstaller). Do not replace it with `onlyBuiltDependencies`.
- Node requirement is `>=22.12` (Electron 45). The app is local-only: keep the loopback binding and do not add remote exposure without auth.

## Docs
Update `README.md` for endpoint, schema, packaging, or user-visible workflow changes. `electron-builder.yml` is the authoritative packaging config.

## Release builds

For each release, capture the local build date (`date +%y%m%d`) and the short hash of the commit being built (`git rev-parse --short HEAD`) once. Use the same values for both release filenames in `release/`:

- macOS: `models-monitor-{YYMMDD}-{COMMIT SHORT HASH}-mac-arm64.dmg`
- Windows: `models-monitor-{YYMMDD}-{COMMIT SHORT HASH}-windows-amd64.dmg`

The Windows target currently produces a portable ZIP. Do not rename ZIP bytes to simulate a DMG. Confirm the intended Windows package format before publishing if the build output differs from the naming rule.
