# AGENTS.md

## Project
Local-only web tool for configuring OpenAI-compatible / Anthropic LLM providers, discovering and testing models, and configuring / calling MCP servers. Fastify 5 + TypeScript API, React 19 + Vite UI, JSON-file persistence. The user-facing source of truth is `README.md`; read it before changing protocol, API, or UI behavior.

## Commands
- `pnpm install`
- `pnpm dev` — API on `127.0.0.1:8787` + Vite on `5173` (`/api` proxied); use http://127.0.0.1:5173 during development
- `pnpm dev:api`, `pnpm dev:web` — run one side only
- `pnpm typecheck` — server + web TypeScript (run before finishing)
- `pnpm build` — compile server and build `dist/public`; `pnpm start` serves the built UI on 8787
- `pnpm mock` — mock OpenAI/Anthropic provider at `http://127.0.0.1:4010/v1` (chat, embeddings, rerank, models)
- No lint or automated test scripts; verify with typecheck/build and exercise the UI or API using the mock.

## Layout
- `src/app.ts` — Fastify instance, error handler, static hosting
- `src/server.ts` — bind address, graceful shutdown
- `src/routes/api.ts` — all REST endpoints and request validation
- `src/store.ts` — JSON store, schema migration, atomic writes
- `src/llm/client.ts` — provider requests and error normalization
- `src/models/identify.ts`, `src/models/probes.ts` — model capability inference and deep probes
- `src/mcp/client.ts` — MCP JSON-RPC over stdio / Streamable HTTP, including `initialize`
- `web/src/App.tsx` — central UI state and handlers; `web/src/components/` — panels, drawers, modals; `web/src/styles.css` — global dark theme
- `web/src/types.ts`, `web/src/api.ts` — mirror server payloads and wrap `fetch`
- `data/providers.json` — gitignored runtime data; never edit while the server is running

## Architecture / conventions
- Server is strict ESM (`module: NodeNext`): relative imports must end in `.js`, even from `.ts` files. The frontend uses Vite/Bundler resolution and no extensions.
- Keep `tsx` for development and TypeScript 5.9; do not switch to Node native TS execution (it will not rewrite `.js` imports to `.ts`).
- Fastify's error handler must be registered before routes; Fastify snapshots it per route.
- Provider keys never leave the server: return `PublicProvider` (`apiKeyMasked`, `hasApiKey`) and mask secrets in history. MCP config headers/env are intentionally returned for editing, but mask `authorization` / `api-key` / `token` / `cookie` in stored call records. Never log request bodies.
- Providers and models are separate records. Tests, manual model additions, and imports create model records. All outbound provider requests are recorded in `history`; MCP calls are recorded separately in `mcpHistory`.
- The store file is currently version 4 (`providers`, `models`, `history`, `mcpServers`, `mcpHistory`). On schema changes, bump the version and add an `open()` migration path. Keep raw response bodies capped at 256 KB.
- MCP stdio testing executes the configured command (only on explicit user test action); HTTP testing sends configured headers to the configured URL. SSE config is supported but SSE invocation is deliberately unsupported — keep UI and README consistent if implementing it.
- UI is Chinese, dark-themed, three-column: sidebar (Providers / MCP tabs), main workspace, right-side history. Provider mode shows models + request history; MCP mode shows selected MCP info + test form + call history. Reuse existing CSS variables/classes; no router or state library.
- Fastify serves `dist/public` with `cache-control: no-store`; Vite assets are content-hashed. Rebuild for 8787 after frontend changes.
- pnpm 12 build approvals use `allowBuilds` in `pnpm-workspace.yaml` (currently esbuild); do not replace it with `onlyBuiltDependencies`.
- This is a local tool with no auth/CORS. Keep the default `127.0.0.1` binding; do not expose it publicly.

## Docs
`README.md` documents setup, protocols, API routes, data model, and security constraints. Update it whenever endpoints, persisted schema, MCP behavior, or user-visible workflows change.
