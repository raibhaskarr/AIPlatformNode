import type { RagDocument, RagIndexResult, RagQuery, RagResult } from "@pravnix/ai-rag-core";

/**
 * A retrieval-augmented generation provider. Products call this contract for index/query/delete;
 * which concrete implementation is behind it (vector-composed, Bedrock KB, Azure AI Search, ...)
 * is invisible above the product's facade — this is the swap point ADR 0004 exists for.
 *
 * `index` semantics: for a given `document.id`, every prior chunk for that id MUST be replaced.
 * A product calling `rag.index([{id: "d1", text: "v2"}])` after previously indexing "v1" of "d1"
 * sees only "v2" content in subsequent queries. Vector-backed providers implement this via
 * `VectorStore.deleteByFilters({ documentId: id })` followed by upsert; managed KBs have their
 * own equivalent semantics.
 *
 * `delete(documentIds)` removes every chunk/row associated with those documents. Unknown ids are
 * silently ignored (same semantics as `VectorStore.delete`).
 */
export interface RagProvider {
  readonly name: string;
  index(documents: RagDocument[], signal?: AbortSignal): Promise<RagIndexResult[]>;
  query(query: RagQuery, signal?: AbortSignal): Promise<RagResult>;
  delete(documentIds: string[], signal?: AbortSignal): Promise<void>;
}

export interface RagProviderResolver {
  tryResolve(name: string): RagProvider | undefined;
}
