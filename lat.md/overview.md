# pi-memory

Persistent memory extension for [pi](https://github.com/badlogic/pi-mono) that learns corrections, preferences, and project patterns from coding sessions and injects them into future conversations.

## Architecture Overview

Four core modules: [[src/store.ts|MemoryStore]] for SQLite persistence, [[src/injector.ts|Context Injector]] for prompt context blocks, [[src/consolidator.ts|Consolidator]] for LLM-powered knowledge extraction, and [[src/index.ts|Extension Entry Point]] for lifecycle hooks, tools, and commands.

The system hooks into the session lifecycle to extract knowledge at session end and inject relevant context at session start, using SQLite for durable storage and LLM-based consolidation for structured extraction.

## Extension Lifecycle

Five pi lifecycle hooks manage the memory pipeline: `session_start`, `before_agent_start`, `agent_end`, `session_before_switch`, and `session_shutdown`.

At session start the store opens and stats are shown. Before each agent run, a `<memory>` block is attached to the run as a custom message, leaving the system prompt untouched. At agent end, messages are queued. At session switch or shutdown, queued messages are consolidated via LLM.

## Tools and Commands

Five tools for manual memory management: `memory_search`, `memory_remember`, `memory_forget`, `memory_lessons`, `memory_stats`. One slash command: `/memory-consolidate` for on-demand extraction.

## Storage

SQLite database at `~/.pi/memory/memory.db` (WAL mode) with three tables: `semantic`, `lessons`, and `events`. Supports FTS5 full-text search with substring fallback.

## Configuration

Read from `~/.pi/agent/settings.json` (global) and `{cwd}/.pi/settings.json` (per-project). Controls lesson injection mode and per-project database path overrides.
