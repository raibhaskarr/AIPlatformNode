# AIPlatformNode

A shared AI execution platform for the Pravnix product family, in TypeScript. This is a
line-for-line-in-spirit port of the architecture proven in the .NET `pravnix-ai-platform` repo,
extended with multimodal input and token streaming from day one.

See [`docs/architecture.md`](docs/architecture.md) for the full package graph and execution
pipeline, and [`docs/adr/0001-shared-ai-execution-platform.md`](docs/adr/0001-shared-ai-execution-platform.md)
for the single most important rule in this repo: **prompts, schemas, and business validation stay
in each product forever.** This platform only ever provides generic execution.

## Packages

### Chat

| Package | Purpose |
| --- | --- |
| `@pravnix/ai-core` | Pure, dependency-free models (`AiRequest`, `AiResponse`, `AiError`, ...) |
| `@pravnix/ai-abstractions` | Contracts: `AiProvider`, `AiProviderResolver`, telemetry |
| `@pravnix/ai-structured-output` | Raw model text → typed value or explicit typed failure |
| `@pravnix/ai-provider-support` | Shared retry/backoff, batching, error mapping, provider contract tests (chat + embeddings) |
| `@pravnix/ai-observability` | Default metadata-only telemetry sink |
| `@pravnix/ai-provider-fake` | Deterministic chat provider for tests/local dev |
| `@pravnix/ai-provider-anthropic` | Claude, via `@anthropic-ai/sdk` |
| `@pravnix/ai-provider-gemini` | Gemini, via `@google/generative-ai` |
| `@pravnix/ai-provider-openai` | OpenAI chat, via `openai` |
| `@pravnix/ai-orchestration` | `AiOrchestratorImpl`: the execution pipeline |

### Embeddings (per [ADR 0004](docs/adr/0004-rag-as-first-class-abstraction.md))

| Package | Purpose |
| --- | --- |
| `@pravnix/ai-embeddings-core` | Pure, dep-free embedding models + vector math (cosine, dot, euclidean, normalize) |
| `@pravnix/ai-embeddings-abstractions` | Contracts: `EmbeddingProvider`, `EmbeddingProviderResolver` |
| `@pravnix/ai-provider-fake-embeddings` | Deterministic embedding provider for tests/local dev |
| `@pravnix/ai-provider-openai-embeddings` | OpenAI text-embedding-3-*, via `openai` |
| `@pravnix/ai-provider-voyage` | Voyage AI (voyage-3, voyage-code-3, ...) via public REST |

### Chunking + vector storage

| Package | Purpose |
| --- | --- |
| `@pravnix/ai-chunking` | `Chunker` contract + `CharacterWindowChunker` (sliding window with overlap) |
| `@pravnix/ai-vector-abstractions` | `VectorStore` contract (upsert / query / delete / deleteByFilters) |
| `@pravnix/ai-vector-memory` | In-memory `VectorStore` for tests and local dev |
| `@pravnix/ai-vector-pgvector` | `VectorStore` backed by Postgres + pgvector; takes a `pg.Pool` as a constructor dep |

### RAG (the `RagProvider` swap point, per [ADR 0004](docs/adr/0004-rag-as-first-class-abstraction.md))

| Package | Purpose |
| --- | --- |
| `@pravnix/ai-rag-core` | Pure, dep-free: `RagDocument`, `RagQuery`, `RagResult`, `RetrievedDocument` |
| `@pravnix/ai-rag-abstractions` | `RagProvider` contract + resolver |
| `@pravnix/ai-rag-fake` | Deterministic RAG provider (word-overlap scoring) for tests and local dev |
| `@pravnix/ai-rag-vector` | `VectorRagProvider` composing `Chunker` + `EmbeddingProvider` + `VectorStore` — the typical self-hosted path |

### Coding-agent CLIs (per [ADR 0003](docs/adr/0003-coding-agent-cli-primitives.md))

| Package | Purpose |
| --- | --- |
| `@pravnix/ai-agent-core` | Pure, dep-free: `AgentRunRequest`, `AgentRunResult`, `AgentChangedFile`, `AgentRunEvent`, `AgentCapabilities` |
| `@pravnix/ai-agent-abstractions` | `CodingAgentCli` contract + resolver |
| `@pravnix/ai-agent-support` | Shared helpers: subprocess (SIGTERM-then-SIGKILL, abort, timeout), `git status --porcelain` parse, worktree lifecycle, allowlist normalization, exit-code → `AiError` mapping |
| `@pravnix/ai-agent-fake` | Deterministic, no-subprocess CLI for tests |
| `@pravnix/ai-agent-claude-code` | Claude Code CLI (`claude` binary) wrapper |
| `@pravnix/ai-agent-codex` | OpenAI Codex CLI (`codex` binary) wrapper |

### Entry point

| Package | Purpose |
| --- | --- |
| `@pravnix/ai-node` | Wiring layer — `createAiPlatform`, the entry point most products use |

## Quick start

```bash
npm install
npm run build
npm run sample             # runs samples/basic-sample (chat) against the fake provider
npm run sample:embeddings  # runs samples/embeddings-sample; add OPENAI_API_KEY / VOYAGE_API_KEY to hit real APIs
npm run sample:retrieval   # runs samples/retrieval-sample (chunk → embed → store → query); add PG_URL to also round-trip through pgvector
npm run sample:rag         # runs samples/rag-sample (same calling code → fake + vector-RAG); add PG_URL to route vector-RAG through pgvector
npm run sample:agent       # runs samples/agent-sample (same calling code → fake CLI); add CLAUDE_BINARY / CODEX_BINARY to also run real CLIs
```

```ts
import { textMessage } from "@pravnix/ai-core";
import { createAiPlatform, createAnthropicProvider } from "@pravnix/ai-node";

const { orchestrator } = createAiPlatform({
  providers: [createAnthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY! })],
  defaultProvider: "claude",
});

const result = await orchestrator.execute({
  name: "my-feature.greet",
  request: { messages: [textMessage("user", "Say hello.")] },
});
```

## Requirements

Node `>=22.3.0 <23`, matching `PravnyaAdmin`/`Pravnya`.

## Docs

- [`docs/architecture.md`](docs/architecture.md)
- [`docs/product-integration.md`](docs/product-integration.md)
- [`docs/security-and-privacy.md`](docs/security-and-privacy.md)
- [`docs/structured-output.md`](docs/structured-output.md)
- [`docs/versioning-and-releases.md`](docs/versioning-and-releases.md)
- [`docs/adr/0001-shared-ai-execution-platform.md`](docs/adr/0001-shared-ai-execution-platform.md)
- [`docs/adr/0002-ts-port-divergences.md`](docs/adr/0002-ts-port-divergences.md)
- [`docs/adr/0003-coding-agent-cli-primitives.md`](docs/adr/0003-coding-agent-cli-primitives.md)
- [`docs/adr/0004-rag-as-first-class-abstraction.md`](docs/adr/0004-rag-as-first-class-abstraction.md)
