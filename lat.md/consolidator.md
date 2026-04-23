# Consolidator

Extracts structured knowledge from session conversations via LLM. Converts raw messages into semantic facts and lessons, filtering out derivable content before storing.

## Consolidation Prompt

Instructs the LLM to extract preferences, project patterns, tool prefs, corrections, and validated approaches. Explicitly excludes derivable content.

## Prompt Construction

Assembles LLM input from the system prompt, current memory state (to avoid duplicates), working directory, and interleaved user/assistant messages capped at 30 pairs with truncation (1000/500 chars).

## Response Parsing

Extracts JSON from raw or code-fenced LLM output. Validates: confidence ≥ 0.8, key format `/^[a-z][a-z0-9._-]*$/`, key length 2–100, value length ≤ 500. Invalid entries silently dropped.

## Derivable Content Filtering

Two filter functions reject entries storing file paths, git history, activity summaries, code snippets, temporary state, file-location facts, or literal commands. Keeps memory focused on durable, non-obvious knowledge.

## Confidence-Based Deduplication

Only entries with confidence ≥ 0.8 stored. Existing keys updated only when new confidence is equal or higher, preventing one-off observations from overwriting established preferences.

## LLM Execution

Invoked via `pi.exec` with `--no-extensions` (prevents recursion) and `claude-sonnet-4-20250514` model (speed priority) with 45-second timeout.
