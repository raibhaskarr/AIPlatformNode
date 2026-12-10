# ADR 0004: RAG as a first-class abstraction

## Status

Accepted. Extends [ADR 0001](0001-shared-ai-execution-platform.md)'s shared-execution
scope to cover embeddings, vector storage, and retrieval, with the same prompt-ownership
boundary preserved.

## Context

Two concrete, validated needs today:

- `bhaskar-agent` needs retrieval over ingested email / Teams / GitHub / Linear in a
  self-hosted Postgres + `pgvector` store.
- `PravnyaAdmin` / `Pravnya`'s Activities page will plausibly use retrieval over
  historical `HomeSession.plan` activities joined with evidence outcomes, for grounded
  generation of new sessions.

Future likely: a product runs on a managed RAG service — AWS Bedrock Knowledge Bases,
Azure AI Search, Pinecone Assistants — instead of composing embeddings + vector store +
chunker directly. Those services do their own chunking/embedding internally and expose a
retrieve-with-prompt-style API; a single-layer `VectorStore`-only abstraction cannot
accept them as a drop-in.

Each product independently re-solving embedding transport, retry, batching, chunking
strategy, vector-store adapter, and retrieval orchestration is the same wasted divergent
effort [ADR 0001](0001-shared-ai-execution-platform.md) exists to prevent.

## Decision

Add RAG to the platform with a **two-level abstraction**, mirroring the chat side's
`AiClient` (low) + `AiProvider` (concrete + identity) split.

**Low-level, composable primitives** — for products that control their own pipeline:

- `@pravnix/ai-embeddings-core` + `@pravnix/ai-embeddings-abstractions`
- `@pravnix/ai-provider-openai-embeddings`, `@pravnix/ai-provider-voyage`,
  `@pravnix/ai-provider-fake-embeddings`
- `@pravnix/ai-chunking` (token-overlap to start; markdown/code strategies when a
  product needs them)
- `@pravnix/ai-vector-abstractions` + `@pravnix/ai-vector-pgvector` +
  `@pravnix/ai-vector-memory`

**High-level, swappable `RagProvider`** — the layer products call for retrieval:

- `@pravnix/ai-rag-core` — `RagQuery`, `RagResult`, `RetrievedDocument` (chunk + score +
  provenance)
- `@pravnix/ai-rag-abstractions` — `RagProvider` contract + resolver
- `@pravnix/ai-rag-vector` — composes `EmbeddingProvider` + `Chunker` + `VectorStore`
  behind the `RagProvider` contract; the typical path for self-hosted pgvector
- `@pravnix/ai-rag-fake` — deterministic for tests
- **Deferred** (speculative-only-not-shipped, per ADR 0001's spirit):
  `@pravnix/ai-rag-bedrock-kb`, `@pravnix/ai-rag-azure-aisearch`,
  `@pravnix/ai-rag-hybrid` (BM25 + vector + rerank). Contracts land now; concrete
  implementations land when a product commits to one.

Products call `RagProvider.query` through a resolver, identical to how they call chat
providers. Whether that resolves to a composed pgvector pipeline or (later) a managed KB
is invisible to the calling code above the product's facade.

What the platform owns at these two layers:

- Embedding, chunking, vector-store, and RAG-provider contracts
- Concrete providers: `openai-embeddings`, `voyage`, `pgvector`, `memory`, `vector-RAG`,
  and fakes for each
- Exactly one `AiTelemetryEvent` per embedding call and per RAG query
- Reusable contract test suite at each layer (same discipline as
  `@pravnix/ai-provider-support`)
- Bounded retry for transient embedding failures (via `@pravnix/ai-provider-support`;
  not stacked by orchestration, per ADR 0001's "no second retry layer" rule)

What it still does not own:

- What gets indexed, what metadata attaches, what `filters` mean to a product — product
  owns
- Prompt construction around retrieved chunks (RAG orchestration: retrieve → format →
  generate) — product owns, per ADR 0001's prompt-ownership boundary
- Which `RagProvider` to pick for which feature — product owns
- The DB connection for `pgvector` — `@pravnix/ai-vector-pgvector` takes a `pg.Pool` as
  a constructor dependency; it never owns, creates, or migrates the database

## Rejected alternatives

- **Single-layer `VectorStore`-only abstraction.** Locks out managed KB services, which
  is the whole reason the `RagProvider` layer exists.
- **RAG prompt orchestration (retrieve → format → generate) in the platform.** Same
  prompt-ownership mistake ADR 0001 rejects. RAG orchestration is per-feature business
  logic — a parent-facing summary and an internal code-search tool format retrieved
  chunks completely differently.
- **Build it in each product independently.** Same duplicated effort ADR 0001 rejects
  for chat; the argument transfers cleanly.
- **Build managed-KB implementations speculatively.** ADR 0001's "built speculatively"
  rejection applies. Contracts land now; a `-bedrock-kb` or `-azure-aisearch`
  implementation lands when a product commits to one.
- **One package owning embeddings + chunking + vector store + RAG together.** Violates
  the one-package-one-concern discipline the rest of the platform follows. Products that
  only need an `EmbeddingProvider` without a full RAG pipeline would end up with
  unrelated dependencies.
- **`PrismaClient` as `@pravnix/ai-vector-pgvector`'s injected dependency.** Ties the
  platform to Prisma. `pg.Pool` is the lowest-common-denominator; a product using Prisma
  wraps it trivially.

## Consequences

- Products can swap `pgvector` ↔ Bedrock KB ↔ Azure AI Search by changing one line in
  their facade, if/when a managed-KB implementation is built.
- Embedding providers and vector stores mix and match — one product may use Voyage with
  pgvector, another OpenAI with memory for tests.
- Adding a new embedding provider, vector store, or RAG provider is one package + passing
  the relevant reusable contract test suite.
- `@pravnix/ai-vector-pgvector` is DB-client-agnostic above `pg`, which means a product
  using Prisma, Drizzle, Knex, or plain `pg` all work the same way at the platform
  boundary.

## What does not change

[ADR 0001](0001-shared-ai-execution-platform.md)'s central rule — prompts, schemas, and
business validation never move into this platform — is unaffected. This ADR adds
execution-only primitives for a new class of execution (embedding generation + vector
retrieval), the same way ADRs 0002 and 0003 added them for streaming/multimodal and CLI
subprocesses respectively. Who owns what content goes into a prompt does not move.
