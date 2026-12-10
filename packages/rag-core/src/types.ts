/**
 * Metadata on RAG documents/results is opaque (`Record<string, unknown>`), same discipline as
 * `@pravnix/ai-vector-abstractions`. The platform never interprets metadata; it round-trips it.
 */
export type RagMetadata = Record<string, unknown>;

/**
 * One document a product hands to `RagProvider.index`. The provider is responsible for chunking
 * (if applicable), embedding (if applicable), and storing — the product only knows "this blob of
 * text, under this id, with this metadata".
 */
export interface RagDocument {
  /**
   * Stable, product-chosen id. Re-indexing with the same id replaces all previously-indexed chunks
   * for that document (vector-backed providers; managed-KB providers behave equivalently).
   */
  id: string;
  text: string;
  metadata?: RagMetadata;
}

export interface RagQuery {
  text: string;
  topK: number;
  /**
   * Optional metadata filter, passed through to the underlying store/service. Equality semantics
   * in Sprint 2.5 across every shipped provider. Richer predicates are provider-specific.
   */
  filters?: RagMetadata;
}

/**
 * One retrieved result. `id` is the *chunk* id from a vector-backed provider; products that want
 * to group back to the source document read `metadata.documentId` which vector-rag providers set
 * automatically.
 */
export interface RetrievedDocument {
  id: string;
  text: string;
  /** Similarity score. Higher = more similar. Range is provider-defined (vector-rag returns [0,1]). */
  score: number;
  metadata: RagMetadata;
}

export interface RagResult {
  query: string;
  documents: RetrievedDocument[];
  /** Diagnostic metadata about the retrieval — provider name, embedding model (if any), retrieval time. */
  metadata: {
    provider: string;
    embeddingModel?: string;
    retrievedAt: string;
  };
}

/** Return value of `RagProvider.index`. Chunk count is 1 for providers that don't chunk. */
export interface RagIndexResult {
  documentId: string;
  chunkCount: number;
}
