# Handoff — AIPlatformNode primitives → virtualAssistant product

Plan-of-record for the next 6 weeks. Written to be picked up cold.

## The shape

Two phases, strict ordering. Every discussion/decision captured from Phase B onward lives in
the memory store the virtualAssistant product owns, searchable via its UI and from Claude
Code via MCP.

- **Phase A** (weeks 1–4): extend AIPlatformNode with embedding / RAG / agent-CLI
  primitives. Platform-only work. No product code.
- **Phase B** (weeks 5–6): `virtualAssistant` product repo — a thin capture + search UI
  consuming the platform. Dog-foods the platform and becomes the memory substrate every
  later product feature builds on.
- **Phase C** (deferred): ingestors (Outlook / Teams / GitHub / Linear), autonomous agent
  loops, Telegram control, Azure VM deployment. Scoped later, after Phase B proves the
  platform.

## Confirmed decisions

| Question | Decision |
|---|---|
| Product repo name | `virtualAssistant` |
| Second coding-agent CLI | OpenAI Codex (not Copilot, not Aider) |
| Model pinning | `modelOverride` on every agent run, mirroring chat's `AiRequestOptions.modelOverride` |
| RAG abstraction | Two-level: composable primitives + swappable `RagProvider` (per ADR 0004) |
| UI shape | Web app (Vite + React + Tailwind), mobile-friendly SPA |
| Auth in Phase B | Local, no auth. Add Microsoft 365 OAuth before Azure VM move. |
| Postgres location Phase B | Docker on laptop, mountable volume so data migrates cleanly to VM in Phase C |
| Tagging | Free-text (`#tag`) to start. Structure later only if a query hurts. |
| TradeSocio IT approval | Already granted (Bhaskar is CTO + global admin). |
| Host (Phase C) | TradeSocio Azure tenant, D2as_v5, Central India, Managed Identity → Key Vault |

## Phase A — AIPlatformNode primitives

All laptop work. No Azure dependency. Each sprint ships as its own PR to AIPlatformNode.

### Sprint 1 — Embedding primitives (week 1)

See [`docs/sprints/sprint-01-embedding-primitives.md`](docs/sprints/sprint-01-embedding-primitives.md).

6 new packages:
- `@pravnix/ai-embeddings-core` + `@pravnix/ai-embeddings-abstractions`
- `@pravnix/ai-provider-openai-embeddings`, `@pravnix/ai-provider-voyage`,
  `@pravnix/ai-provider-fake-embeddings`
- Updates to `@pravnix/ai-node` + `@pravnix/ai-provider-support` +
  `@pravnix/ai-observability`

Exit: `samples/embeddings-sample` runs clean across fake + (if keyed) openai + voyage.
ADR 0004 merged.

### Sprint 2 — Vector + chunking (week 2)

- `@pravnix/ai-chunking` (token-overlap strategy only; markdown/code chunkers deferred)
- `@pravnix/ai-vector-abstractions`, `@pravnix/ai-vector-pgvector`, `@pravnix/ai-vector-memory`
- `@pravnix/ai-vector-pgvector` takes a `pg.Pool` as a constructor dep — DB-client-agnostic
  above `pg` (per ADR 0004)

Exit: in-memory store round-trips, pgvector adapter upserts + queries against a local
Postgres with HNSW index.

### Sprint 2.5 — RagProvider layer (3 days)

- `@pravnix/ai-rag-core`, `@pravnix/ai-rag-abstractions`
- `@pravnix/ai-rag-vector` — composes `EmbeddingProvider` + `Chunker` + `VectorStore`
- `@pravnix/ai-rag-fake`

Exit: `samples/rag-sample` queries through both fake and vector-pgvector RAG with the same
calling code.

### Sprint 3 — Agent CLI primitives (1.5 weeks)

Per [ADR 0003](docs/adr/0003-coding-agent-cli-primitives.md).

- `@pravnix/ai-agent-core`, `@pravnix/ai-agent-abstractions`, `@pravnix/ai-agent-support`
- `@pravnix/ai-agent-fake` (ship first, per house convention)
- `@pravnix/ai-agent-claude-code`, `@pravnix/ai-agent-codex`
- Reusable contract test suite in `-support` that both real implementations pass

Exit: `samples/agent-sample` runs the same task through fake + Claude Code + Codex,
returning identical `AgentRunResult` shape.

### Sprint 3.5 — Buffer / docs cleanup (0.5 weeks)

Contract test tightening, README passes, architecture.md package-graph update. Phase A
closes cleanly before any product code starts.

## Phase B — virtualAssistant product

New repo `virtualAssistant/`, sibling to `AIPlatformNode/`. Uses `file:` dep pattern per
`AIPlatformNode/docs/versioning-and-releases.md`. Node 22, TS strict, Prisma, pnpm,
Vitest — mirrors PravnyaAdmin conventions.

### Sprint 4 — Backend scaffold + facade (week 5)

- Repo scaffold (ESLint, Prettier, tsconfig, Dockerfile stub, docker-compose.dev.yml with
  Postgres 16 + pgvector)
- Prisma schema baseline: `Entry` (captured text + source), `EntryChunk` (+embedding),
  `EntryTag`, `Collection`, `AuditLog`
- Facade `ai.service.ts` wrapping AIPlatformNode — holds all prompts + zod schemas +
  per-feature failure policy (per ADR 0001 + `product-integration.md`)
- Capture API (`POST /entries`) — accepts text, chunks, embeds, stores
- Search API (`GET /search?q=...`) — embeds query, pgvector top-k, returns ranked entries
  with provenance
- Secrets: reuse ORMSV2's `enc:v1:` / `akv:` provider directly — do not push secrets into
  AIPlatformNode (not an AI concern)
- MCP server scaffold exposing `search_memory`, `get_entry`, `list_recent` tools

Exit: curl-level E2E — capture an entry → search for it → retrieve with the right chunk +
provenance. MCP server registerable in Claude Code on laptop.

### Sprint 5 — Web UI + dog-food (week 6)

- Vite + React + Tailwind, single-page app
- Three screens: Capture, Search, Entry detail
- Mobile-friendly (test on phone)
- Capture box with tag autocomplete from existing `#tags`
- Search with semantic ranking, highlighted matching chunks
- Entry detail: full text + "related entries" via retrieval
- No auth for Phase B (localhost only; add M365 OAuth before VM move)
- Dog-food target: 50+ real captured entries from planning conversations across
  bhaskar-agent / Pravnya / AIPlatformNode discussions by end of week 6

Exit: 2 weeks of day-to-day use. Measure: % of searches where the top-3 includes what you
wanted; frequency of "I forgot about that, good find."

## Phase C — Ingestors + Azure (deferred, scope at Phase B exit)

Planned in the earlier handoff pattern; not committed to a week-by-week plan yet. Decisions
to make at Phase B exit:

- Which ingestors first (Outlook vs GitHub vs Linear) based on which surface actually
  produces the most useful signal in daily work
- Azure VM provisioning (per earlier Azure spec: D2as_v5, Central India, Managed
  Identity, Key Vault, Tailscale)
- Microsoft 365 OAuth for the UI + Graph API for mail/Teams
- Telegram control surface
- Daily digest cron
- Autonomous coding agent dispatcher (per the original bhaskar-agent Phase 3b plan)

## Cross-cutting rules (apply across every phase)

1. **ADR 0001's prompt-ownership boundary is sacred.** Prompts/schemas/business validation
   live in the product (virtualAssistant), never in AIPlatformNode. Every ADR added
   (0003, 0004) explicitly restates this.
2. **Fake provider ships before real providers**, every time. Mirrors existing platform
   discipline.
3. **Contract test suites in `*-support` packages** — every real provider/CLI passes the
   same suite the fake does. Prevents drift.
4. **No speculative implementations.** Managed-KB RAG providers (Bedrock KB, Azure AI
   Search), markdown-aware chunkers, additional CLIs (Aider, Gemini CLI) land only when a
   product commits to using them. Contracts exist as extension points; implementations
   don't.
5. **`modelOverride` is a required field on every agent run** (per ADR 0003). Chat already
   has `AiRequestOptions.modelOverride`; keep the shape identical for consistency.
6. **Telemetry parity**: exactly one `AiTelemetryEvent` per chat call / embedding call /
   RAG query / agent CLI run. Same shape, discriminated by `operation.kind`.

## Risks & open questions

1. **virtualAssistant directory path typo**: existing
   `/home/bhaskar/tradesocio/virtualassitant/` is misspelled (missing 's' in "assistant").
   New repo should be `virtualAssistant/`. Decide: remove empty misspelled dir, or keep
   both? Recommendation: `rm -rf` the empty one before Sprint 4.
2. **Voyage API without official SDK**: raw-HTTP implementation. Watch for rate limits;
   tests must not hit real API by default.
3. **Postgres migration from laptop → Azure VM in Phase C**: Docker volume + `pg_dump`
   plan. Schedule a trial restore before committing.
4. **Pravnya coordination**: Pravnya and PravnyaAdmin have their own AI module today
   (`backend/src/modules/ai/`). Migrating them to consume AIPlatformNode is out of scope
   for this plan — handle as a separate track once AIPlatformNode is stable.
5. **virtualAssistant repo location**: under `tradesocio/` (consistent with existing
   structure + it's a TradeSocio-internal tool) vs standalone under `/home/bhaskar/`.
   Recommendation: `tradesocio/virtualAssistant/`.

## Next actions, in order

1. Review + merge [ADR 0003](docs/adr/0003-coding-agent-cli-primitives.md) and
   [ADR 0004](docs/adr/0004-rag-as-first-class-abstraction.md)
2. Review [`docs/sprints/sprint-01-embedding-primitives.md`](docs/sprints/sprint-01-embedding-primitives.md)
3. Sprint 1 kick-off: create workspace directories, scaffold the 6 new packages, start
   with `embeddings-core` (zero-dep, pure types) → `embeddings-abstractions` → fake
   provider → real providers
4. Open PR against AIPlatformNode when Sprint 1 exit criteria are met

## References

- [ADR 0001](docs/adr/0001-shared-ai-execution-platform.md) — the prompt-ownership rule
- [ADR 0002](docs/adr/0002-ts-port-divergences.md) — streaming + multimodal + SDKs
- [ADR 0003](docs/adr/0003-coding-agent-cli-primitives.md) — agent CLI primitives
- [ADR 0004](docs/adr/0004-rag-as-first-class-abstraction.md) — RAG abstraction
- [Sprint 1 spec](docs/sprints/sprint-01-embedding-primitives.md)
- [`docs/architecture.md`](docs/architecture.md), [`docs/product-integration.md`](docs/product-integration.md)
- Earlier conversation artefacts: `ai-agent-architecture-discussion.md` (in
  `/mnt/c/Users/BhaskarRoy/Downloads/`), `HANDOFF-growth-ai-narrative.md` (in
  `PravnyaAdmin/`)
