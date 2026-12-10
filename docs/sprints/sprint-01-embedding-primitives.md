# Sprint 1 — Embedding primitives

PR-sized spec. Target: one week solo. Ships as one or two PRs against AIPlatformNode.

## Goal

Products can call embedding providers (OpenAI, Voyage, Fake) through AIPlatformNode with
telemetry parity to chat execution. Zero product knowledge of provider SDK details, zero
knowledge of batching mechanics, zero knowledge of which model's dimensions are what.

Validated by `samples/embeddings-sample` running clean across all three providers.

## Scope

In-scope (this sprint):
- Models, abstractions, three concrete providers (OpenAI, Voyage, Fake)
- Batching (automatic within the provider; configurable `maxBatchSize`)
- Retry on transient failures via existing `@pravnix/ai-provider-support`
- Error normalization to the existing `AiError` codes
- Telemetry parity: one `AiTelemetryEvent` per batched call
- Reusable contract test suite in `-provider-support` (same pattern as chat providers)
- Wiring in `@pravnix/ai-node` — opt-in `embeddingProviders` on `createAiPlatform`
- Sample app demonstrating round-trip

Out-of-scope (later sprints):
- Vector storage (Sprint 2)
- Chunking (Sprint 2)
- `RagProvider` (Sprint 2.5)
- Agent CLIs (Sprint 3)
- Multimodal embeddings — deferred until a product needs them
- Streaming embeddings — not a thing
- Embedding caching — product concern per ADR 0001
- Re-ranking — product concern

## Package layout

New packages:

```
packages/
├── embeddings-core/                  @pravnix/ai-embeddings-core
├── embeddings-abstractions/          @pravnix/ai-embeddings-abstractions
└── embedding-providers/              (new workspace dir)
    ├── openai/                       @pravnix/ai-provider-openai-embeddings
    ├── voyage/                       @pravnix/ai-provider-voyage
    └── fake/                         @pravnix/ai-provider-fake-embeddings
```

Updated packages:

```
packages/
├── node/                             add create*EmbeddingProvider factories, extend createAiPlatform
├── provider-support/                 add batched() helper, extend contract test runner
└── observability/                    extend AiTelemetryEvent to discriminate operation.kind
```

Workspace config update in root `package.json`:

```json
"workspaces": [
  "packages/*",
  "packages/providers/*",
  "packages/embedding-providers/*",   // new
  "samples/*"
]
```

## Public API surface

### `@pravnix/ai-embeddings-core`

Zero dependencies. Pure types + distance math.

```ts
export interface EmbeddingRequest {
  texts: string[];                   // 1..n; provider handles batching internally
  modelOverride?: string;            // same semantics as AiRequestOptions.modelOverride
  context?: AiExecutionContext;      // re-use existing — productId/tenantId/featureId
}

export interface EmbeddingResponse {
  vectors: number[][];               // same length as request.texts, same order
  model: string;                     // e.g. "text-embedding-3-small"
  dimensions: number;                // length of each vector
  usage: { promptTokens: number; totalTokens: number };
}

// Pure functions, dep-free, exported for product-side similarity math
export function cosineSimilarity(a: number[], b: number[]): number;
export function dotProduct(a: number[], b: number[]): number;
export function euclideanDistance(a: number[], b: number[]): number;
export function normalize(v: number[]): number[];
```

### `@pravnix/ai-embeddings-abstractions`

```ts
export interface EmbeddingProvider {
  readonly name: string;             // "openai-embeddings" | "voyage" | "fake-embeddings"
  readonly dimensions: number;       // provider's fixed dimension for its configured model
  generate(request: EmbeddingRequest, signal?: AbortSignal): Promise<EmbeddingResponse>;
}

export interface EmbeddingProviderResolver {
  tryResolve(name: string): EmbeddingProvider | undefined;
  readonly names: readonly string[];
}

export function createEmbeddingProviderResolver(
  providers: readonly EmbeddingProvider[]
): EmbeddingProviderResolver;
```

Shape mirrors `AiProvider` / `AiProviderResolver` deliberately — a reader familiar with
the chat side should recognize the pattern immediately.

### Concrete providers

```ts
// @pravnix/ai-provider-openai-embeddings
export function createOpenAiEmbeddingProvider(options: {
  apiKey: string;
  model?: string;                    // default "text-embedding-3-small"
  maxBatchSize?: number;             // default 100 (OpenAI's max is 2048 but 100 is safer)
  baseURL?: string;                  // for test/mock
}): EmbeddingProvider;

// @pravnix/ai-provider-voyage
export function createVoyageEmbeddingProvider(options: {
  apiKey: string;
  model?: string;                    // default "voyage-3"
  maxBatchSize?: number;             // default 128 (Voyage's limit)
  baseURL?: string;
}): EmbeddingProvider;

// @pravnix/ai-provider-fake-embeddings
export function createFakeEmbeddingProvider(options?: {
  name?: string;                     // default "fake-embeddings"
  dimensions?: number;               // default 1536 (matches text-embedding-3-small)
  latencyMs?: number;                // default 0; set for latency-sensitive tests
}): EmbeddingProvider;
```

### `@pravnix/ai-node` (extended)

```ts
// Existing signature stays. Additive only.
export function createAiPlatform(options: {
  providers: AiProvider[];
  embeddingProviders?: EmbeddingProvider[];     // new, optional
  defaultProvider?: string;
  defaultEmbeddingProvider?: string;             // new, optional
  telemetrySink?: AiTelemetrySink;
  contentLoggingPolicy?: ContentLoggingPolicy;
}): {
  orchestrator: AiOrchestrator;
  embeddings?: EmbeddingProviderResolver;        // new, only defined if embeddingProviders passed
  telemetrySink: AiTelemetrySink;
};
```

Products that don't need embeddings don't pass `embeddingProviders` and get `embeddings:
undefined`, ignore it. Opt-in. Zero behavior change for existing callers.

Re-exports from `@pravnix/ai-node`:

```ts
export {
  createOpenAiEmbeddingProvider,
  createVoyageEmbeddingProvider,
  createFakeEmbeddingProvider,
} from "...";
export type { EmbeddingProvider, EmbeddingRequest, EmbeddingResponse } from "...";
export { cosineSimilarity, dotProduct, euclideanDistance, normalize } from "...";
```

## Batching semantics (shared across providers)

Automatic, provider-internal. Caller never sees it.

- `generate({ texts: [t1, ..., tN] })` where N > maxBatchSize → provider splits into
  `ceil(N / maxBatchSize)` upstream calls, concatenates results, returns in request order.
- **Fail-whole-call semantics for Sprint 1**: if any sub-batch fails after retries, the
  entire `generate()` call fails with `AiError`. No partial results returned. Simpler +
  predictable; add `{ partialSuccess: true }` option later if a product needs it.
- Retry is applied per-sub-batch via `withRetry`, not around the whole call.
- Telemetry: **one** event per `generate()` call, regardless of how many sub-batches were
  issued. `AiTelemetryEvent.metadata.batchCount` records the split; `metadata.textCount`
  records total texts.

## Error normalization

Reuse existing `AiError` codes exactly:

| Condition | Code |
|---|---|
| Missing API key / 401 | `AuthenticationFailure` |
| 429 (rate limit) | `RateLimited` |
| 408 / network timeout | `Timeout` |
| 5xx | `ProviderUnavailable` |
| Model name invalid | `InvalidConfiguration` |
| Request validation (empty texts, etc.) | `InvalidConfiguration` |
| Unknown | `Unknown` |

Abort (`AbortError`) propagates as a real thrown exception, never as a failed result —
same rule as chat execution (see `docs/architecture.md`).

## Telemetry

Extend `AiTelemetryEvent` with an `operation.kind` discriminator (if not already there):

```ts
interface AiTelemetryEvent {
  operation: {
    kind: "chat" | "embedding";       // new discriminator
    name: string;
    provider: string;
    model: string;
  };
  context?: AiExecutionContext;
  success: boolean;
  latencyMs: number;
  errorCode?: string;
  metadata: {
    // chat-only: repairCount, promptTokens, completionTokens
    // embedding-only: textCount, batchCount, promptTokens, totalTokens
    [key: string]: unknown;
  };
}
```

`@pravnix/ai-observability`'s default sink logs at the same level for both kinds — one
line per call, metadata-only, no content.

## Reusable contract test suite

Add to `packages/provider-support/src/embedding-contract.ts`:

```ts
export interface EmbeddingProviderContractSuiteOptions {
  factory: () => EmbeddingProvider;    // fresh per test
  expectedDimensions: number;
  supportsRealApi?: boolean;           // skip API-touching tests if false (for fake)
}

export function runEmbeddingProviderContractSuite(
  options: EmbeddingProviderContractSuiteOptions
): void;
```

Tests the suite enforces:
1. `generate({ texts: ["hello"] })` returns one vector of `expectedDimensions`
2. `generate({ texts: ["a", "b", "c"] })` returns 3 vectors in request order
3. `generate({ texts: [... > maxBatchSize] })` returns exactly `textCount` vectors
4. Empty `texts` fails with `InvalidConfiguration`
5. Abort signal propagates as thrown exception, not failed result
6. Telemetry sink receives one event per call, with correct `operation.kind === "embedding"`
7. (if real) Two identical inputs produce identical vectors (determinism guarantee from provider)

Each concrete provider package calls `runEmbeddingProviderContractSuite` in its own test
file. Fake provider must pass the same suite.

## Files to create

Approximate — final file list is a design output, not a mandate.

### `packages/embeddings-core/`
```
package.json
tsconfig.json
src/
  index.ts              — re-exports
  types.ts              — EmbeddingRequest, EmbeddingResponse
  distance.ts           — cosineSimilarity, dotProduct, euclideanDistance, normalize
  distance.test.ts
README.md
```

### `packages/embeddings-abstractions/`
```
package.json
tsconfig.json
src/
  index.ts
  provider.ts           — EmbeddingProvider interface
  resolver.ts           — EmbeddingProviderResolver + createEmbeddingProviderResolver
  resolver.test.ts
README.md
```

### `packages/embedding-providers/openai/`
```
package.json             — depends on @pravnix/ai-embeddings-core, -abstractions,
                           -provider-support, -core (for AiError), openai ^4.68.0
tsconfig.json
src/
  index.ts
  provider.ts            — createOpenAiEmbeddingProvider
  batch.ts               — generic batching helper (or import from provider-support)
  errors.ts              — SDK error → AiErrorCode mapping
  provider.test.ts       — mocked openai client + runEmbeddingProviderContractSuite
README.md
```

### `packages/embedding-providers/voyage/`
```
package.json             — depends on -embeddings-core, -abstractions, -provider-support,
                           -core; raw fetch, no Voyage SDK
tsconfig.json
src/
  index.ts
  provider.ts
  client.ts              — thin fetch wrapper
  errors.ts
  provider.test.ts       — mocked fetch + contract suite
README.md
```

### `packages/embedding-providers/fake/`
```
package.json             — depends only on -embeddings-core, -abstractions
tsconfig.json
src/
  index.ts
  provider.ts            — createFakeEmbeddingProvider
  hash.ts                — deterministic text → vector via FNV-1a or similar
  provider.test.ts       — self-contract-suite run
README.md
```

### `samples/embeddings-sample/`
```
package.json             — depends on @pravnix/ai-node
tsconfig.json
src/
  index.ts               — embeds 3 strings through fake, openai (if env), voyage (if env)
                           prints dimensions + cosine distances
README.md
```

### Updates to existing packages
- `packages/node/src/index.ts` — add create*EmbeddingProvider re-exports, extend `createAiPlatform`
- `packages/provider-support/src/batched.ts` — add generic batching helper
- `packages/provider-support/src/embedding-contract.ts` — the reusable suite
- `packages/observability/src/types.ts` — extend `AiTelemetryEvent.operation.kind`
- Root `package.json` — add `packages/embedding-providers/*` workspace glob
- Root `tsconfig.json` — add new packages to references
- Root `README.md` — add new packages to the table
- `docs/architecture.md` — update dependency diagram

## Done definition

Must all be true to merge:

- [ ] All 6 new packages build cleanly (`npm run build`)
- [ ] `npm run typecheck` passes repo-wide
- [ ] Every new package has a passing test file
- [ ] `runEmbeddingProviderContractSuite` passes for openai, voyage, fake
- [ ] `samples/embeddings-sample` runs clean against fake with no env vars
- [ ] `samples/embeddings-sample` runs clean against openai + voyage when `OPENAI_API_KEY`
      / `VOYAGE_API_KEY` present (manual verification; CI uses fake only)
- [ ] Root README's package table updated
- [ ] `docs/architecture.md`'s dependency diagram updated
- [ ] ADR 0004 merged (contracts described here depend on its decisions landing first)
- [ ] CHANGELOG entry (if that's the convention here — check what 0.1.0-preview.1 shipped
      alongside)
- [ ] One `samples/embeddings-sample` invocation printed in the PR description, showing
      real output

## Dependencies on other work

- **ADR 0004 merged first.** Everything here enacts decisions from ADR 0004.
- **No dependency on ADR 0003 or Sprint 3.** Embedding providers are independent of agent
  CLIs.
- **No dependency on Azure.** All laptop work.

## Risks

1. **OpenAI SDK's `embeddings.create` return shape** — verify it carries token-usage like
   chat completions does. If not, synthesize `usage: { promptTokens: 0, totalTokens: 0 }`
   and note in the provider README.
2. **Voyage API shape drift** — no SDK, raw fetch. Pin a specific API version in the URL
   if Voyage exposes one; otherwise document the API version against which this was
   written in the package README.
3. **Deterministic fake's dimension/model confusion** — ensure the fake's default
   dimensions (1536) match a real model (text-embedding-3-small) so a product writing
   tests against the fake doesn't silently break when it swaps to the real provider with
   different dimensions.
4. **CI without API keys** — contract suite must run against fake only in CI. Real-API
   runs happen locally with env vars; document the one-liner clearly.

## Effort

~1 week solo. Rough split: 2 days scaffolding + core + abstractions + fake + contract
suite; 2 days openai + voyage providers; 1 day sample + docs + PR polish.

## What ships after this

Sprint 2 picks up where this leaves off: `@pravnix/ai-chunking` + `@pravnix/ai-vector-*`.
The `EmbeddingProvider` from Sprint 1 becomes a constructor dependency to the vector-RAG
provider in Sprint 2.5.
