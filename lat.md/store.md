# MemoryStore

SQLite-backed persistent memory store using Node's `node:sqlite`. Provides CRUD for semantic facts and lessons, FTS5 search with BM25 ranking, deduplication, and an audit event log.

## Data Model

Three tables: `semantic` (key-value facts with confidence), `lessons` (corrections with dedup), and `events` (audit log). Semantic keys are normalized to lowercase.

## FTS5 Virtual Tables

FTS5 is SQLite's full-text search module using external content mode. Content lives in base tables; FTS5 maintains separate inverted indexes.

### BM25 Ranking

BM25 is a probabilistic ranking algorithm used by FTS5, Elasticsearch, and Lucene. It scores relevance based on term frequency saturation, IDF weighting, and length normalization.

**Key features:**
- **Term frequency saturation**: Unlike TF-IDF which scales linearly, BM25 applies diminishing returns to repeated term matches (a term appearing 20× does not score 20× higher)
- **Length normalization**: Longer documents are not automatically penalized
- **IDF weighting**: Rare terms receive higher weight than common terms

The default parameters are `k₁=1.2` (term saturation) and `b=0.75` (length normalization). Results use `ORDER BY bm25(table)` — **lower scores indicate higher relevance**, opposite to many other ranking systems.

### FTS5 Trigger Synchronization

Six triggers maintain index sync: `semantic_ai/ad/au` and `lessons_fts_ai/ad/au`.

These triggers automatically update the FTS5 index when rows are inserted, deleted, or updated in the content tables. The special syntax `INSERT INTO fts_table(fts_table, ...) VALUES('delete', ...)` removes entries from the FTS5 index. This protocol is required because FTS5 virtual tables handle deletions differently from regular SQLite tables.

### FTS5 Availability Detection

pi-memory detects FTS5 support at startup via try/catch.

If `CREATE VIRTUAL TABLE ... USING fts5()` fails, the `hasFTS5` flag remains false and the extension falls back to substring matching. Node.js's `node:sqlite` (available in Node 22+) does not guarantee FTS5 availability on all platforms, so this detection is essential for cross-platform compatibility.

### Fallback Search

When FTS5 is unavailable, pi-memory uses a linear scan with substring matching.

The fallback implementation (`_searchSemanticFallback`, `_searchLessonsFallback`) loads all rows into memory, calculates term-count scores, and sorts by matching ratio. This O(n) approach works well for small datasets but does not scale to large collections. The fallback is essential because not all Node.js builds include FTS5.

## Semantic Operations

Set/get/delete/list/search for key-value facts with dotted prefixes. BM25 ranking via FTS5 when available, else substring fallback.

## Lesson Operations

Add/get/list/search/delete with exact-match and Jaccard dedup. Soft-delete flag. BM25 ranking via FTS5 when available.

## Full-Text Search

FTS5 virtual tables with auto-sync triggers when available, using BM25 ranking. Falls back to in-memory substring matching when FTS5 is not compiled in.

**FTS5 query capabilities:**
- **Multi-term OR**: `'term1 OR term2'` matches documents containing either term
- **Multi-term AND**: `'term1 AND term2'` matches documents containing both terms
- **Phrase search**: `'"exact phrase"'` matches the exact phrase
- **Prefix search**: `'term*'` matches words starting with "term"
- **NEAR proximity**: `'term1 NEAR term2'` matches terms within 10 tokens
- **Column specifiers**: `'key:term'` matches only in the key column

When FTS5 is unavailable, the fallback uses substring matching with term-count scoring, which works for small datasets but does not scale to large collections.

## Transaction Safety

All writes wrapped in `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` transactions via `withLock`. SQLite configured with WAL mode and 5-second busy timeout. FTS5 index updates occur within the same transaction as base table operations for consistency.

## Statistics

`stats()` returns counts of semantic facts, non-deleted lessons, and total events, surfaced in the status bar and `memory_stats` tool.
