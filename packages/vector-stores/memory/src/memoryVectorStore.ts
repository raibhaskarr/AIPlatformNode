import { cosineSimilarity } from "@pravnix/ai-embeddings-core";
import type {
  VectorMetadata,
  VectorQuery,
  VectorQueryResult,
  VectorStore,
  VectorStoreUpsert,
} from "@pravnix/ai-vector-abstractions";

export interface MemoryVectorStoreOptions {
  /** Required: all rows in this store must match this dimension. */
  dimensions: number;
  /** Name under which this store identifies itself; default "memory". */
  name?: string;
}

interface StoredRow {
  id: string;
  text: string;
  embedding: number[];
  metadata: VectorMetadata;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

/** Shallow key-equality: every key in `filters` must exist in `metadata` with a deep-equal value. */
function matchesFilters(metadata: VectorMetadata, filters: VectorMetadata | undefined): boolean {
  if (!filters) return true;
  for (const [k, v] of Object.entries(filters)) {
    if (!deepEqual(metadata[k], v)) return false;
  }
  return true;
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x, i) => deepEqual(x, b[i]));
  }
  const ak = Object.keys(a as object).sort();
  const bk = Object.keys(b as object).sort();
  if (ak.length !== bk.length || ak.some((k, i) => k !== bk[i])) return false;
  return ak.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * Trivial in-memory implementation — a `Map<id, row>` behind `upsert`/`query`/`delete`. No
 * persistence, no concurrency controls, no scalability; strictly for contract-suite tests,
 * product-side unit tests, and local dev before a real store is wired up.
 *
 * Similarity: cosine, mapped to `[0, 1]` via `(1 + cos) / 2` so scores are non-negative and
 * comparable to the pgvector adapter's output (which does the same mapping).
 */
export class MemoryVectorStore implements VectorStore {
  readonly name: string;
  readonly dimensions: number;
  private readonly rows = new Map<string, StoredRow>();

  constructor(options: MemoryVectorStoreOptions) {
    if (!Number.isFinite(options.dimensions) || options.dimensions <= 0) {
      throw new Error(`MemoryVectorStore: dimensions must be a positive integer, got ${options.dimensions}.`);
    }
    this.dimensions = options.dimensions;
    this.name = options.name ?? "memory";
  }

  async upsert(items: VectorStoreUpsert[], signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw abortError();
    for (const item of items) {
      if (item.embedding.length !== this.dimensions) {
        throw new Error(
          `MemoryVectorStore.upsert: embedding for id "${item.id}" has length ${item.embedding.length}, expected ${this.dimensions}.`
        );
      }
      this.rows.set(item.id, {
        id: item.id,
        text: item.text,
        embedding: [...item.embedding],
        metadata: { ...(item.metadata ?? {}) },
      });
    }
  }

  async query(query: VectorQuery, signal?: AbortSignal): Promise<VectorQueryResult[]> {
    if (signal?.aborted) throw abortError();
    if (query.vector.length !== this.dimensions) {
      throw new Error(
        `MemoryVectorStore.query: vector has length ${query.vector.length}, expected ${this.dimensions}.`
      );
    }
    if (query.topK <= 0) return [];

    const scored: VectorQueryResult[] = [];
    for (const row of this.rows.values()) {
      if (!matchesFilters(row.metadata, query.filters)) continue;
      const cos = cosineSimilarity(query.vector, row.embedding);
      // Map cosine from [-1, 1] → [0, 1] so scores align with pgvector's `1 - (embedding <=> query)`.
      const score = (cos + 1) / 2;
      scored.push({
        id: row.id,
        text: row.text,
        embedding: [...row.embedding],
        metadata: { ...row.metadata },
        score,
      });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, query.topK);
  }

  async delete(ids: string[], signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw abortError();
    for (const id of ids) this.rows.delete(id);
  }

  async deleteByFilters(filters: VectorMetadata, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw abortError();
    if (!filters || Object.keys(filters).length === 0) return;
    const toDelete: string[] = [];
    for (const row of this.rows.values()) {
      if (matchesFilters(row.metadata, filters)) toDelete.push(row.id);
    }
    for (const id of toDelete) this.rows.delete(id);
  }

  /** Test/debug helper: number of rows currently stored. */
  size(): number {
    return this.rows.size;
  }
}

export function createMemoryVectorStore(options: MemoryVectorStoreOptions): MemoryVectorStore {
  return new MemoryVectorStore(options);
}
