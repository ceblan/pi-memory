# Context Injector

Builds a `<memory>` XML block from stored facts and lessons for injection into a run. Two modes: selective (search-based) and fallback (prefix-based dump).

The extension delivers the block as a custom turn message on `before_agent_start`, never by editing the system prompt.

## Selective Injection

When a prompt is provided, searches semantic memory via FTS5/substring matching against prompt terms. Also searches by project slug from cwd for project-specific context, deduplicating by key.

## Fallback Injection

When no prompt is available, dumps facts by prefix into sections: User Preferences (`pref.*`), Project Context (`project.*`), Tool Preferences (`tool.*`), Lessons, and User (`user.*`). Project entries filtered by slug match or high confidence.

## Lesson Injection Modes

Controlled by `lessonInjection` config. `"all"` (default) injects every lesson. `"selective"` filters by FTS relevance, project context, and always-includes `general` category lessons, capped at 15.

## Selective Lesson Filtering

Three-stage strategy: (1) FTS search by prompt, (2) search by project slug, (3) always include `general` lessons. Deduplicated by ID, capped at 15 results.

## Context Block Format

Wrapped in `<memory>...</memory>` tags with `## Section` headings and `- ` bullets. Negative lessons get `DON'T:` prefix. Appended caveat warns about stale facts. Capped at 8000 characters.

## Staleness Indicators

Semantic entries show age warnings: 30+ days in parentheses, 90+ days with `⚠️` verification advisory. Prevents treating outdated facts as current truth.

## Project Slug Extraction

Extracts project identifier from cwd by taking the last meaningful path component, skipping generic directories like `workplace`, `local`, `home`, `src`, `scratch`.
