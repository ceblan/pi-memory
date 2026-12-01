# Extension Entry Point

Main extension module (`src/index.ts`) registering lifecycle hooks, tools, and commands with the pi extension API. Orchestrates the full memory pipeline.

## Session Lifecycle Hooks

Five hooks manage the pipeline: `session_start` opens the store, `before_agent_start` attaches context to the run, `agent_end` collects messages, `session_before_switch` consolidates, `session_shutdown` closes.

`before_agent_start` returns `{ message: { customType: "pi-memory", content, display: false } }` and never rewrites `systemPrompt`. Pi stores that message in the session and sends it with the turn, so the system prompt stays byte-identical between turns and the provider cache prefix survives. Runs with `messageType: "custom"` are skipped: they carry no user prompt to search against.

## Configuration Resolution

`resolveDbPath` checks local `{cwd}/.pi/settings.json` for `"pi-memory".localPath` override, falling back to `~/.pi/memory/memory.db`. `readSettingsConfig` merges global and local settings with local precedence.

## Tool Registration

Five tools: `memory_search` (FTS/substring search), `memory_remember` (manual creation at 0.95 confidence), `memory_forget` (soft-delete), `memory_lessons` (list with category filter), `memory_stats` (counts and DB path).

## Message Collection

`agent_end` extracts text from message content (string or array format) into bounded queues of 60 entries each, shifting oldest when exceeded to prevent unbounded growth.

## Consolidation Trigger

Runs automatically when ≥3 user messages collected, at session switch or shutdown. Sends to LLM, parses response, applies results. Errors silently caught (best-effort at shutdown).

## Bootstrap Script

Standalone `src/bootstrap.ts` imports historical sessions from session-search index, batches them, and runs LLM consolidation to pre-populate memory. Supports `--dry-run`, `--limit N`, `--batch-size N`.
