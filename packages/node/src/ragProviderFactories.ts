import type { RagProvider, RagProviderResolver } from "@pravnix/ai-rag-abstractions";
export type { RagProvider, RagProviderResolver } from "@pravnix/ai-rag-abstractions";
export type {
  RagDocument,
  RagIndexResult,
  RagMetadata,
  RagQuery,
  RagResult,
  RetrievedDocument,
} from "@pravnix/ai-rag-core";

import { FakeRagProvider, type FakeRagProviderOptions } from "@pravnix/ai-rag-fake";
import { VectorRagProvider, type VectorRagProviderOptions } from "@pravnix/ai-rag-vector";

export function createFakeRagProvider(options: FakeRagProviderOptions = {}): RagProvider {
  return new FakeRagProvider(options);
}

export function createVectorRagProvider(options: VectorRagProviderOptions): RagProvider {
  return new VectorRagProvider(options);
}
