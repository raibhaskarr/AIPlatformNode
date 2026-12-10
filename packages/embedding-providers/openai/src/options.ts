/**
 * Known OpenAI embedding model dimensions (as of 2026). Kept narrow: if a caller configures a
 * model not in this list, we require them to pass `dimensions` explicitly so we never guess and
 * silently produce vectors of a size that doesn't match what the product's vector store expects.
 */
export const OPENAI_EMBEDDING_MODEL_DIMENSIONS: Record<string, number> = {
  "text-embedding-3-small": 1536,
  "text-embedding-3-large": 3072,
  "text-embedding-ada-002": 1536,
};

export interface OpenAiEmbeddingProviderOptions {
  apiKey: string;
  /** Default: "text-embedding-3-small". */
  model?: string;
  /**
   * Required if `model` is not in the known-dimensions table above. Lets callers run unknown or
   * newer models without having to wait for this package to learn about them.
   */
  dimensions?: number;
  /** Max texts per upstream call. OpenAI's hard ceiling is 2048; 100 is the safer default. */
  maxBatchSize?: number;
  maxRetries?: number;
  timeoutMs?: number;
  baseUrl?: string;
  organization?: string;
  /** Name under which this provider registers in a resolver; default "openai-embeddings". */
  name?: string;
}

export interface ResolvedOpenAiEmbeddingProviderOptions {
  apiKey: string;
  model: string;
  dimensions: number;
  maxBatchSize: number;
  maxRetries: number;
  timeoutMs: number;
  baseUrl?: string;
  organization?: string;
  name: string;
}

export function resolveOpenAiEmbeddingOptions(
  options: OpenAiEmbeddingProviderOptions
): ResolvedOpenAiEmbeddingProviderOptions {
  if (!options.apiKey) {
    throw new Error("@pravnix/ai-provider-openai-embeddings: apiKey is required.");
  }
  const model = options.model ?? "text-embedding-3-small";
  const known = OPENAI_EMBEDDING_MODEL_DIMENSIONS[model];
  const dimensions = options.dimensions ?? known;
  if (dimensions === undefined) {
    throw new Error(
      `@pravnix/ai-provider-openai-embeddings: model "${model}" is not a known OpenAI embedding model; pass an explicit \`dimensions\` option to use it.`
    );
  }
  return {
    apiKey: options.apiKey,
    model,
    dimensions,
    maxBatchSize: options.maxBatchSize ?? 100,
    maxRetries: options.maxRetries ?? 3,
    timeoutMs: options.timeoutMs ?? 60_000,
    baseUrl: options.baseUrl,
    organization: options.organization,
    name: options.name ?? "openai-embeddings",
  };
}
