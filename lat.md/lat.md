This directory defines the high-level concepts, business logic, and architecture of this project using markdown. It is managed by [lat.md](https://www.npmjs.com/package/lat.md) — a tool that anchors source code to these definitions. Install the `lat` command with `npm i -g lat.md` and run `lat --help`.

## Sections

Index of all documentation sections in this project.

- [[overview]] — Architecture, lifecycle, tools, storage, and configuration overview
- [[store]] — SQLite-backed MemoryStore with semantic facts, lessons, FTS5, and transactions
- [[injector]] — Context block builder for system prompt injection (selective and fallback modes)
- [[consolidator]] — LLM-powered knowledge extraction from session conversations
- [[extension]] — Extension entry point with lifecycle hooks, tools, and commands
- [[tests]] — Test specifications with `require-code-mention` enforcement
