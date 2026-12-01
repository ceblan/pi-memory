---
lat:
  require-code-mention: true
---
# Tests

Test specifications for the pi-memory extension covering store operations, context injection, and consolidation parsing.

## Store Tests

Verify CRUD operations, search, deduplication, and transaction safety of the MemoryStore class.

### Semantic set and get

Stores a semantic fact by key and retrieves it, confirming value, confidence, and source are preserved.

### Higher confidence wins

When two facts share the same key, the entry with higher confidence is retained. A lower-confidence update is silently discarded.

### Same or higher confidence updates

A fact can be overwritten when the new entry has equal or higher confidence than the existing one.

### List with prefix

Listing semantic facts filtered by key prefix (e.g. `project.rosie.`) returns only matching entries, preserving dot-namespace hierarchy.

### Search by keyword

Substring search over semantic keys and values returns relevant results. Demonstrates basic keyword matching across the key-value space.

### FTS5 search basic query

Full-text search with a single term returns matching entries when FTS5 is available, using BM25 ranking.

### FTS5 search multi-term OR

Full-text search with multiple space-separated terms uses OR logic, returning entries matching any term.

### FTS5 search no results for nonsense

Search queries that match nothing return an empty array, not an error.

### FTS5 search special characters handled safely

Search queries containing quotes, parentheses, and other special characters are properly escaped and do not throw.

### TouchAccessed updates last_accessed

Calling `touchAccessed` on a set of keys sets their `last_accessed` timestamp, enabling staleness tracking in the injector.

### Delete

Deleting a semantic fact removes it from the store. Subsequent `getSemantic` returns undefined.

### Delete nonexistent returns false

Attempting to delete a non-existent key returns false without error.

### Lesson add and list

Adding a lesson with rule, category, source, and negative flag stores it retrievable by category filter.

### Lesson exact dedup

Adding a lesson that exactly matches an existing rule (case-insensitive) is rejected with reason `"duplicate"`.

### Lesson Jaccard dedup

Adding a lesson with ≥ 0.7 Jaccard similarity to an existing rule is rejected with reason `"similar"`, preventing near-duplicate lessons.

### Lesson soft delete

Deleting a lesson sets `is_deleted = 1` rather than removing the row. Subsequent `getLesson` returns undefined for soft-deleted entries.

### Lesson empty rule rejected

Adding a lesson with an empty or whitespace-only rule is rejected with reason `"empty rule"`.

### Lesson negative flag preserved

The `negative` boolean flag on lessons is correctly stored and retrieved, distinguishing corrections from validated approaches.

### SearchLessons by keyword

Full-text search over lesson rules and categories returns relevant results ranked by FTS match quality.

### SearchLessons returns empty for nonsense

Search queries that match no lessons return an empty array.

### Events logs operations

All write operations (create, update, delete) on semantic facts and lessons are recorded in the events audit log.

### Stats returns counts

The `stats()` method returns accurate counts of semantic facts, non-deleted lessons, and total events.

## Injector Tests

Verify context block construction for both fallback and selective injection modes.

### Empty store returns empty block

When the store has no data, `buildContextBlock` returns an empty string and zero counts.

### Preferences included in fallback mode

In fallback mode (no prompt), stored `pref.*` facts appear under a "User Preferences" heading with proper key formatting.

### Lessons with DON'T prefix for negative

Negative lessons are formatted with `DON'T:` prefix under a "Learned Corrections" heading.

### Wrapped in memory tags

The context block is always wrapped in `<memory>...</memory>` XML tags.

### Project context scoped to cwd

In fallback mode, `project.*` facts are filtered by project slug derived from cwd. Entries for other projects are excluded unless high confidence (≥ 0.9).

### Selective searches by prompt

In selective mode with a prompt, semantic search returns entries matching the prompt terms rather than dumping all entries by prefix.

### Selective always includes lessons

Even when the prompt matches no semantic entries, lessons are always included in the context block.

### Selective filters lessons by relevance

In `"selective"` lesson injection mode, lessons are filtered by FTS match against the prompt plus project context, while `"general"` category lessons are always included.

### Selective mode all includes all lessons

In `"all"` lesson injection mode, every lesson is included regardless of prompt relevance.

### Selective includes project context when cwd matches

When a cwd is provided that matches a project slug, project-specific entries are pulled into the context via secondary search.

### Selective returns only lessons when prompt matches nothing

When no semantic entries match the prompt, the block contains only lessons (no semantic section) with the correct stats counts.

## Consolidator Tests

Verify prompt construction and LLM response parsing for the consolidation pipeline.

### Includes conversation messages

The consolidation prompt contains the actual user and assistant messages from the session, plus the working directory.

### Truncates long messages

User messages are truncated to 1000 chars and assistant messages to 500 chars to keep the prompt within reasonable size.

### Caps at 30 message pairs

The consolidation prompt includes at most 30 interleaved user/assistant message pairs, even if more were collected.

### Includes current facts in prompt

Existing semantic facts are included in a "Current Memory State" section so the LLM can avoid duplicating or contradicting stored knowledge.

### Includes current lessons in prompt

Existing lessons are listed so the LLM avoids extracting duplicates. Values longer than 120 chars are truncated with an ellipsis indicator.

### Truncates long values in memory state

Memory state values exceeding 120 characters are truncated with `…` to keep the prompt compact.

### Parses valid JSON

A valid JSON response with semantic and lesson arrays is correctly parsed into typed `ExtractedMemory` objects.

### Parses JSON in markdown code block

LLM responses wrapped in markdown code fences (with or without `json` language tag) are correctly extracted and parsed.

### Rejects low confidence

Semantic entries with confidence below 0.8 are filtered out during parsing.

### Rejects invalid key format

Semantic entries with keys that don't match `/^[a-z][a-z0-9._-]*$/` or are shorter than 2 characters are rejected.

### Accepts flexible key prefixes

Keys like `family.brother`, `health.allergy`, `config.theme`, and bare keys like `wife` are accepted, validating that the prefix system is not rigidly enforced.

### Rejects single-char keys

Keys shorter than 2 characters are rejected during parsing.

### Returns empty for garbage input

Non-JSON input returns empty semantic and lesson arrays without throwing.

### Returns empty for empty response

An empty string response returns empty arrays without error.

### Handles missing fields gracefully

Entries with missing required fields (no value, no confidence, no rule) are silently dropped rather than causing parse errors.

## Extension Tests

Behavior of the `before_agent_start` handler, driven through a fake `pi` that captures the registered hooks.

### System prompt unchanged across turns

Two runs with different user prompts and several minutes between them return the same effective system prompt, byte for byte, so the provider cache prefix survives every turn.

### Memory arrives as a turn message

Each run returns a `pi-memory` custom message holding the memory relevant to that prompt, and none of the memory that only matches the other prompt.

### Custom message runs get no injection

A run started by `pi.sendMessage(..., { triggerTurn: true })` carries no user prompt, so the handler returns nothing instead of dumping the fallback block.
