import type { Chunker } from "@pravnix/ai-chunking";
import type { EmbeddingProvider } from "@pravnix/ai-embeddings-abstractions";
import type { RagProvider } from "@pravnix/ai-rag-abstractions";
import type {
  RagDocument,
  RagIndexResult,
  RagQuery,
  RagResult,
  RetrievedDocument,
} from "@pravnix/ai-rag-core";
import type { VectorStore } from "@pravnix/ai-vector-abstractions";

export interface VectorRagProviderOptions {
  /** Name under which this provider identifies itself; default "vector-rag". */
  name?: string;
  chunker: Chunker;
  embeddings: EmbeddingProvider;
  store: VectorStore;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortError();
}

const DOCUMENT_ID_KEY = "documentId";

function chunkId(documentId: string, chunkIndex: number): string {
  return `${documentId}#${chunkIndex}`;
}

/**
 * The typical composed implementation of `RagProvider`: chunk the document → embed each chunk →
 * upsert to the vector store with ids like `${documentId}#${chunkIndex}` and metadata including
 * `{ documentId, chunkIndex, startChar, endChar }`. Queries embed once and delegate to the
 * store's nearest-neighbor search; results are returned per-chunk (products that want the source
 * document group by `metadata.documentId`).
 *
 * Re-index semantics: for each document, we call `store.deleteByFilters({ documentId })` first,
 * then upsert the fresh chunks. This prevents stale chunks surviving a text change that shrinks
 * the chunk count. Costs one extra DELETE per document on re-index; a product that genuinely
 * can't afford that is free to call into the composed primitives directly.
 */
export class VectorRagProvider implements RagProvider {
  readonly name: string;
  private readonly chunker: Chunker;
  private readonly embeddings: EmbeddingProvider;
  private readonly store: VectorStore;

  constructor(options: VectorRagProviderOptions) {
    if (!options.chunker) throw new Error("@pravnix/ai-rag-vector: chunker is required.");
    if (!options.embeddings) throw new Error("@pravnix/ai-rag-vector: embeddings is required.");
    if (!options.store) throw new Error("@pravnix/ai-rag-vector: store is required.");
    if (options.embeddings.dimensions !== options.store.dimensions) {
      throw new Error(
        `@pravnix/ai-rag-vector: embedding dimensions (${options.embeddings.dimensions}) must match store dimensions (${options.store.dimensions}).`
      );
    }
    this.name = options.name ?? "vector-rag";
    this.chunker = options.chunker;
    this.embeddings = options.embeddings;
    this.store = options.store;
  }

  async index(documents: RagDocument[], signal?: AbortSignal): Promise<RagIndexResult[]> {
    throwIfAborted(signal);
    const results: RagIndexResult[] = [];

    for (const doc of documents) {
      throwIfAborted(signal);

      // Replace any prior chunks for this document id. See the class JSDoc for why this is here.
      await this.store.deleteByFilters({ [DOCUMENT_ID_KEY]: doc.id }, signal);

      const chunks = this.chunker.chunk(doc.text, doc.metadata);
      if (chunks.length === 0) {
        results.push({ documentId: doc.id, chunkCount: 0 });
        continue;
      }

      const texts = chunks.map((c) => c.text);
      const response = await this.embeddings.generate({ texts }, signal);

      await this.store.upsert(
        chunks.map((chunk, i) => ({
          id: chunkId(doc.id, chunk.chunkIndex),
          text: chunk.text,
          embedding: response.vectors[i],
          metadata: {
            ...chunk.metadata,
            [DOCUMENT_ID_KEY]: doc.id,
            chunkIndex: chunk.chunkIndex,
            startChar: chunk.startChar,
            endChar: chunk.endChar,
          },
        })),
        signal
      );

      results.push({ documentId: doc.id, chunkCount: chunks.length });
    }

    return results;
  }

  async query(query: RagQuery, signal?: AbortSignal): Promise<RagResult> {
    throwIfAborted(signal);
    const embedded = await this.embeddings.generate({ texts: [query.text] }, signal);
    const results = await this.store.query(
      { vector: embedded.vectors[0], topK: query.topK, filters: query.filters },
      signal
    );

    const documents: RetrievedDocument[] = results.map((r) => ({
      id: r.id,
      text: r.text,
      score: r.score,
      metadata: r.metadata,
    }));

    return {
      query: query.text,
      documents,
      metadata: {
        provider: this.name,
        embeddingModel: this.embeddings.model,
        retrievedAt: new Date().toISOString(),
      },
    };
  }

  async delete(documentIds: string[], signal?: AbortSignal): Promise<void> {
    throwIfAborted(signal);
    for (const id of documentIds) {
      throwIfAborted(signal);
      await this.store.deleteByFilters({ [DOCUMENT_ID_KEY]: id }, signal);
    }
  }
}

export function createVectorRagProvider(options: VectorRagProviderOptions): VectorRagProvider {
  return new VectorRagProvider(options);
}
