# AGENTS.md

## Project
Electron desktop app for configuring LLM providers over OpenAI Chat Completions (`/chat/completions`), OpenAI Responses (`/responses`) or Anthropic Messages (`/messages`), testing models, and configuring / calling MCP servers. The Electron main process embeds a Fastify 5 API; the UI is React 19 + Vite. TypeScript throughout, packaged with electron-builder. `README.md` is the user-facing source of truth for features, protocols, API, and data layout.

## Agent output
- Use English for both `thinking` and `response` in every session on this repository; do not switch languages mid-session.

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

## Docs
Update `README.md` for endpoint, schema, packaging, or user-visible workflow changes. `electron-builder.yml` is the authoritative packaging config.

## Release builds

For each release, capture the local build date (`date +%y%m%d`) and the short hash of the commit being built (`git rev-parse --short HEAD`) once. Use the same values for both release filenames in `release/`:

- macOS: `models-monitor-{YYMMDD}-{COMMIT SHORT HASH}-mac-arm64.dmg`
- Windows: `models-monitor-{YYMMDD}-{COMMIT SHORT HASH}-windows-amd64.dmg`

The Windows target currently produces a portable ZIP. Do not rename ZIP bytes to simulate a DMG. Confirm the intended Windows package format before publishing if the build output differs from the naming rule.
