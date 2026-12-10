/**
 * Known Voyage embedding model dimensions. As with the OpenAI provider, unknown models require an
 * explicit `dimensions` override so we never guess silently and produce vectors the product's
 * vector store can't accept.
 */
export const VOYAGE_EMBEDDING_MODEL_DIMENSIONS: Record<string, number> = {
  "voyage-3": 1024,
  "voyage-3-large": 1024,
  "voyage-3-lite": 512,
  "voyage-code-3": 1024,
  "voyage-finance-2": 1024,
  "voyage-law-2": 1024,
};

/** Voyage distinguishes query vs document inputs for retrieval quality. */
export type VoyageInputType = "query" | "document" | undefined;

export interface VoyageEmbeddingProviderOptions {
  apiKey: string;
  /** Default: "voyage-3". */
  model?: string;
  /** Required if `model` is not in the known-dimensions table. */
  dimensions?: number;
  /** Max texts per upstream call. Voyage's documented ceiling is 128. */
  maxBatchSize?: number;
  maxRetries?: number;
  timeoutMs?: number;
  /** Override API base; defaults to the public Voyage endpoint. */
  baseUrl?: string;
  /** Pass "query" when embedding a search query, "document" when embedding a corpus item. */
  inputType?: VoyageInputType;
  /** Name under which this provider registers in a resolver; default "voyage". */
  name?: string;
}

export interface ResolvedVoyageEmbeddingProviderOptions {
  apiKey: string;
  model: string;
  dimensions: number;
  maxBatchSize: number;
  maxRetries: number;
  timeoutMs: number;
  baseUrl: string;
  inputType: VoyageInputType;
  name: string;
}

export function resolveVoyageEmbeddingOptions(
  options: VoyageEmbeddingProviderOptions
): ResolvedVoyageEmbeddingProviderOptions {
  if (!options.apiKey) {
    throw new Error("@pravnix/ai-provider-voyage: apiKey is required.");
  }
  const model = options.model ?? "voyage-3";
  const known = VOYAGE_EMBEDDING_MODEL_DIMENSIONS[model];
  const dimensions = options.dimensions ?? known;
  if (dimensions === undefined) {
    throw new Error(
      `@pravnix/ai-provider-voyage: model "${model}" is not a known Voyage embedding model; pass an explicit \`dimensions\` option to use it.`
    );
  }
  return {
    apiKey: options.apiKey,
    model,
    dimensions,
    maxBatchSize: options.maxBatchSize ?? 128,
    maxRetries: options.maxRetries ?? 3,
    timeoutMs: options.timeoutMs ?? 60_000,
    baseUrl: options.baseUrl ?? "https://api.voyageai.com/v1",
    inputType: options.inputType,
    name: options.name ?? "voyage",
  };
}
