/**
 * Metadata is opaque to the platform — `Record<string, unknown>` is explicit about that. Filter
 * semantics (equality, range, array-contains, etc.) are store-specific; every concrete store
 * documents what its `filters` field supports.
 */
export type VectorMetadata = Record<string, unknown>;

/** One item being written into a VectorStore. */
export interface VectorStoreUpsert {
  /** Stable, product-chosen id. Upsert semantics: same id overwrites existing row. */
  id: string;
  /** The source text this vector was computed from. Stored alongside the vector for retrieval. */
  text: string;
  /** Must match the store's declared `dimensions`. Stores reject mismatched vectors. */
  embedding: number[];
  metadata?: VectorMetadata;
}

export interface VectorQuery {
  /** The query embedding. Must match the store's declared `dimensions`. */
  vector: number[];
  topK: number;
  /**
   * Optional metadata filter. Equality semantics across every store built in Sprint 2:
   *  - `{ source: "outlook" }` matches rows whose metadata has `source === "outlook"`
   *  - absent / empty object = no filter
   * Richer operators (ranges, array-contains, OR) are a per-store extension when a product needs them.
   */
  filters?: VectorMetadata;
}

export interface VectorQueryResult {
  id: string;
  text: string;
  embedding: number[];
  metadata: VectorMetadata;
  /** Similarity score. Higher = more similar. Range is store-defined (cosine stores return 0..1 after mapping). */
  score: number;
}

/**
 * A durable store of (text, vector, metadata) rows with nearest-neighbor retrieval. Concrete
 * implementations: `@pravnix/ai-vector-memory`, `@pravnix/ai-vector-pgvector`.
 *
 * The contract is deliberately narrow — upsert/query/delete only. Richer surface area (paginated
 * listing, metadata-only scans, collection management) is a per-store extension and does not
 * belong in the common contract until a product needs it from more than one store.
 */
export interface VectorStore {
  readonly name: string;
  /** All vectors in this store have this dimension; upserts of a different size are rejected. */
  readonly dimensions: number;

  upsert(items: VectorStoreUpsert[], signal?: AbortSignal): Promise<void>;
  query(query: VectorQuery, signal?: AbortSignal): Promise<VectorQueryResult[]>;
  delete(ids: string[], signal?: AbortSignal): Promise<void>;
  /**
   * Delete every row whose metadata matches `filters` (same equality semantics as `query.filters`).
   * Empty filters is a no-op and must NOT wipe the store — callers who want "delete everything"
   * should be explicit about it with their own code.
   *
   * Added in Sprint 2.5 so RAG providers can re-index a document (delete prior chunks for a
   * document id, then upsert new ones) without needing to track every chunk id. Required on the
   * contract because the implementation is cheap in both of today's concrete stores and the
   * alternative (query-then-delete loop) is awkward and lossy at large scale.
   */
  deleteByFilters(filters: VectorMetadata, signal?: AbortSignal): Promise<void>;
}
