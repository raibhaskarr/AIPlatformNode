import type { AiProvider, AiTelemetrySink, ContentLoggingPolicy } from "@pravnix/ai-abstractions";
import type { CodingAgentCli, CodingAgentCliResolver } from "@pravnix/ai-agent-abstractions";
import { DictionaryCodingAgentCliResolver } from "@pravnix/ai-agent-abstractions";
import type { EmbeddingProvider, EmbeddingProviderResolver } from "@pravnix/ai-embeddings-abstractions";
import { DictionaryEmbeddingProviderResolver } from "@pravnix/ai-embeddings-abstractions";
import type { RagProvider, RagProviderResolver } from "@pravnix/ai-rag-abstractions";
import { DictionaryRagProviderResolver } from "@pravnix/ai-rag-abstractions";
import { ConsoleAiTelemetrySink } from "@pravnix/ai-observability";
import { AiOrchestratorImpl, DictionaryAiProviderResolver } from "@pravnix/ai-orchestration";

export interface CreateAiPlatformOptions {
  providers: AiProvider[];
  defaultProvider?: string;
  /**
   * Optional embedding providers, same registration pattern as `providers`. A product that only
   * does chat passes nothing here; the returned `embeddings` resolver is then undefined.
   */
  embeddingProviders?: EmbeddingProvider[];
  defaultEmbeddingProvider?: string;
  /**
   * Optional RAG providers. A product that only does chat + embeddings (no retrieval) passes
   * nothing here; the returned `rag` resolver is then undefined.
   */
  ragProviders?: RagProvider[];
  defaultRagProvider?: string;
  /**
   * Optional coding-agent CLIs (per ADR 0003). A product that doesn't drive external CLIs passes
   * nothing here; the returned `codingAgents` resolver is then undefined.
   */
  codingAgentClis?: CodingAgentCli[];
  defaultCodingAgentCli?: string;
  telemetrySink?: AiTelemetrySink;
  contentLoggingPolicy?: ContentLoggingPolicy;
}

export interface AiPlatform {
  orchestrator: AiOrchestratorImpl;
  /** Only defined when `embeddingProviders` was passed. */
  embeddings?: EmbeddingProviderResolver;
  /** The configured default embedding provider name, if any. */
  defaultEmbeddingProvider?: string;
  /** Only defined when `ragProviders` was passed. */
  rag?: RagProviderResolver;
  /** The configured default RAG provider name, if any. */
  defaultRagProvider?: string;
  /** Only defined when `codingAgentClis` was passed. */
  codingAgents?: CodingAgentCliResolver;
  /** The configured default coding-agent CLI name, if any. */
  defaultCodingAgentCli?: string;
  telemetrySink: AiTelemetrySink;
}

/**
 * The single wiring entry point a product calls once at startup — the Node-idiomatic equivalent
 * of the .NET platform's `AddPravnixAiOrchestration`. Products build their OWN facade on top of
 * `orchestrator` / `embeddings` / `rag` / `codingAgents`; never inject them directly into a
 * controller/route handler. See docs/product-integration.md.
 */
export function createAiPlatform(options: CreateAiPlatformOptions): AiPlatform {
  const resolver = new DictionaryAiProviderResolver(options.providers);
  const telemetrySink =
    options.telemetrySink ?? new ConsoleAiTelemetrySink({ policy: options.contentLoggingPolicy ?? "MetadataOnly" });
  const orchestrator = new AiOrchestratorImpl({
    resolver,
    telemetrySink,
    defaultProvider: options.defaultProvider ?? "fake",
  });

  const embeddings = options.embeddingProviders
    ? new DictionaryEmbeddingProviderResolver(options.embeddingProviders)
    : undefined;

  const rag = options.ragProviders ? new DictionaryRagProviderResolver(options.ragProviders) : undefined;

  const codingAgents = options.codingAgentClis
    ? new DictionaryCodingAgentCliResolver(options.codingAgentClis)
    : undefined;

  return {
    orchestrator,
    embeddings,
    defaultEmbeddingProvider: options.defaultEmbeddingProvider,
    rag,
    defaultRagProvider: options.defaultRagProvider,
    codingAgents,
    defaultCodingAgentCli: options.defaultCodingAgentCli,
    telemetrySink,
  };
}
