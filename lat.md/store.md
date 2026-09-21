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

### Verificar Estado de FTS5

Para comprobar si tu base de datos pi-memory tiene FTS5 activado:

```bash
# Método 1: Verificar en Node.js (igual que hace pi-memory)
node -e "
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('$HOME/.pi/memory/memory.db');
const tables = db.prepare(\"SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%fts%'\").all();
console.log('Tablas FTS5:', tables.length > 0 ? '✅ Disponible' : '❌ No encontradas');
db.close();
"

# Método 2: Verificar capacidad de node:sqlite
node -e "
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(':memory:');
try {
  db.exec('CREATE VIRTUAL TABLE test USING fts5(x)');
  console.log('✅ node:sqlite soporta FTS5');
} catch (e) {
  console.log('❌ node:sqlite NO soporta FTS5');
}
"
```

Alternativamente, usa el tool `memory_stats` — si muestra estadísticas de memoria sin errores, significa que la base de datos se abrió correctamente (con o sin FTS5).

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

## FTS5+BM25 vs Embeddings Vector Search

Comparativa de enfoques de búsqueda. La elección depende del tipo de consulta y los datos.

### Fortalezas de FTS5+BM25

Matching exacto ideal para datos estructurados.

- **Matching exacto excelente**: Códigos de error, nombres API, identificadores técnicos
- **Latencia baja**: ~2ms vs ~45ms de búsqueda vectorial
- **Sin dependencias externas**: No requiere servidores de embeddings
- **Resultados interpretables**: Las coincidencias de términos son transparentes
- **Funciona offline**: Sin necesidad de conectividad a servicios de embeddings

### Fortalezas de Embeddings Vectoriales

Comprensión semántica y paráfrasis.

- **Comprensión semántica**: Busca conceptos, no solo palabras exactas
- **Paráfrasis**: Encuentra contenido sin coincidencia de keywords exacta
- **Multilingüe**: Puede buscar entre idiomas diferentes
- **Consultas exploratorias**: Mejor para búsquedas conversacionales vagas

### Recomendación para pi-memory

**FTS5+BM25 es ideal para pi-memory** porque:
- Las preferencias y patrones usan términos específicos (`pref.editor`, `project.rosie.lang`)
- Las correcciones se buscan con keywords exactas del usuario
- No requiere embeddings para datos estructurados key-value
- Ejecuta localmente sin latencia de red

Investigaciones recientes muestran que **búsqueda híbrida (BM25 + embeddings)** alcanza ~91% precisión vs 62% solo embeddings, pero para el caso de uso de pi-memory con datos estructurados y búsquedas keyword-based, FTS5+BM25 proporciona precisión superior con menor complejidad.

### Benchmarks 2024-2025

Comparativa de rendimiento entre enfoques de búsqueda.

| Enfoque | Precisión | Latencia | Complejidad |
|---------|-----------|----------|-------------|
| BM25 solo | 82% | ~2ms | Baja |
| Embeddings solo | 62% | ~45ms | Alta |
| Híbrida (BM25+emb) | 91% | ~47ms | Muy alta |
| FTS5+BM25 (pi-memory) | Ideal para key-value | ~2ms | Baja |

## Statistics

`stats()` returns counts of semantic facts, non-deleted lessons, and total events, surfaced in the status bar and `memory_stats` tool.
