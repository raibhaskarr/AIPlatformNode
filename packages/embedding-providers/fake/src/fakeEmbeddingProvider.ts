import { AiProviderError, createAiError } from "@pravnix/ai-core";
import type { EmbeddingProvider } from "@pravnix/ai-embeddings-abstractions";
import type { EmbeddingRequest, EmbeddingResponse } from "@pravnix/ai-embeddings-core";
import { textToVector } from "./hash";

export interface FakeEmbeddingProviderOptions {
  name?: string;
  model?: string;
  dimensions?: number;
  /** Simulated per-call latency; default 0. Set non-zero only for latency-sensitive tests. */
  latencyMs?: number;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Deterministic, network-free EmbeddingProvider. Used for contract tests, product-side unit
 * tests, and local development without real API keys — never a hand-rolled mock, same discipline
 * as `FakeAiProvider` on the chat side.
 */
export class FakeEmbeddingProvider implements EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  readonly dimensions: number;
  private readonly latencyMs: number;

  constructor(options: FakeEmbeddingProviderOptions = {}) {
    this.name = options.name ?? "fake-embeddings";
    this.dimensions = options.dimensions ?? 1536;
    this.model = options.model ?? `fake-embeddings-${this.dimensions}`;
    this.latencyMs = options.latencyMs ?? 0;
  }

  async generate(request: EmbeddingRequest, signal?: AbortSignal): Promise<EmbeddingResponse> {
    if (signal?.aborted) throw abortError();
    if (!request.texts || request.texts.length === 0) {
      throw new AiProviderError(createAiError("InvalidConfiguration", "EmbeddingRequest.texts must contain at least one string.", false));
    }

    if (this.latencyMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(resolve, this.latencyMs);
        if (signal) {
          const onAbort = () => {
            clearTimeout(timeout);
            reject(abortError());
          };
          signal.addEventListener("abort", onAbort, { once: true });
        }
      });
      if (signal?.aborted) throw abortError();
    }

    const vectors = request.texts.map((t) => textToVector(t, this.dimensions));
    const promptTokens = request.texts.reduce((n, t) => n + estimateTokens(t), 0);

    return {
      vectors,
      model: this.model,
      dimensions: this.dimensions,
      usage: { promptTokens, totalTokens: promptTokens },
    };
  }
}
