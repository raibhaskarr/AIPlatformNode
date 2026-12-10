import type { RagProvider } from "@pravnix/ai-rag-abstractions";
import type {
  RagDocument,
  RagIndexResult,
  RagMetadata,
  RagQuery,
  RagResult,
  RetrievedDocument,
} from "@pravnix/ai-rag-core";

export interface FakeRagProviderOptions {
  name?: string;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

interface StoredDoc {
  id: string;
  text: string;
  metadata: RagMetadata;
}

/** Normalize-then-tokenize for substring/word-overlap scoring. */
function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
}

/**
 * Word-overlap score between query and doc, in [0, 1]. Trivial; matches the deterministic,
 * dep-free spirit of the other fake providers. Not a real retrieval implementation.
 */
function overlapScore(queryText: string, docText: string): number {
  const q = new Set(tokens(queryText));
  if (q.size === 0) return 0;
  const d = new Set(tokens(docText));
  let hits = 0;
  for (const t of q) if (d.has(t)) hits += 1;
  return hits / q.size;
}

function matchesFilters(metadata: RagMetadata, filters: RagMetadata | undefined): boolean {
  if (!filters) return true;
  for (const [k, v] of Object.entries(filters)) {
    if (JSON.stringify(metadata[k]) !== JSON.stringify(v)) return false;
  }
  return true;
}

/**
 * Deterministic, network-free RagProvider. One document = one "chunk" (the fake doesn't chunk).
 * Scoring is word-overlap between query and document text. Used for contract tests and
 * product-side unit tests — never a hand-rolled mock.
 */
export class FakeRagProvider implements RagProvider {
  readonly name: string;
  private readonly docs = new Map<string, StoredDoc>();

  constructor(options: FakeRagProviderOptions = {}) {
    this.name = options.name ?? "fake-rag";
  }

  async index(documents: RagDocument[], signal?: AbortSignal): Promise<RagIndexResult[]> {
    if (signal?.aborted) throw abortError();
    const results: RagIndexResult[] = [];
    for (const doc of documents) {
      this.docs.set(doc.id, { id: doc.id, text: doc.text, metadata: { ...(doc.metadata ?? {}) } });
      results.push({ documentId: doc.id, chunkCount: 1 });
    }
    return results;
  }

  async query(query: RagQuery, signal?: AbortSignal): Promise<RagResult> {
    if (signal?.aborted) throw abortError();
    const scored: RetrievedDocument[] = [];
    for (const doc of this.docs.values()) {
      if (!matchesFilters(doc.metadata, query.filters)) continue;
      const score = overlapScore(query.text, doc.text);
      scored.push({
        id: doc.id,
        text: doc.text,
        score,
        metadata: { ...doc.metadata, documentId: doc.id, chunkIndex: 0 },
      });
    }
    scored.sort((a, b) => b.score - a.score);
    return {
      query: query.text,
      documents: scored.slice(0, Math.max(0, query.topK)),
      metadata: {
        provider: this.name,
        retrievedAt: new Date().toISOString(),
      },
    };
  }

  async delete(documentIds: string[], signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw abortError();
    for (const id of documentIds) this.docs.delete(id);
  }
}

export function createFakeRagProvider(options: FakeRagProviderOptions = {}): FakeRagProvider {
  return new FakeRagProvider(options);
}
