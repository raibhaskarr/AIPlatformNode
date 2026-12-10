# ADR 0003: Coding-agent CLI primitives

## Status

Accepted. Scoped revisit of [ADR 0001](0001-shared-ai-execution-platform.md)'s rejection of
a speculative generic agent framework. The trigger ADR 0001 named — "revisit only when a
product has a concrete, validated need" — has arrived.

## Context

`bhaskar-agent` (the TradeSocio-internal coding/triage agent) needs to drive external
coding-agent CLIs — Claude Code and OpenAI Codex today, likely Aider / Gemini CLI / Copilot
CLI later — as part of its orchestrator loop. Multiple products will run the same CLIs with
different allowlists, model pins, worktrees, and workflows:

- `bhaskar-agent` spawns a CLI per ticket in an isolated worktree
- `PravnyaAdmin` / `Pravnya` will plausibly use a CLI for one-off content ops (batch
  drafting `SkillHomeGuide` entries, taxonomy audits)
- Any future product that wants an agentic coding path will hit the same need

Each product independently re-solving subprocess spawn, sandbox/allowlist normalization,
output capture, exit-code → error mapping, and worktree lifecycle is the exact wasted
divergent effort [ADR 0001](0001-shared-ai-execution-platform.md) exists to prevent for
chat providers. The same argument applies here.

## Decision

Add agent-CLI execution to the platform's scope, **bounded to execution concerns only**.
New packages, mirroring the existing chat-provider layout:

- `@pravnix/ai-agent-core` — `AgentRunRequest`, `AgentRunResult`, `AgentChangedFile`,
  `AgentCapabilities` models. Pure, dependency-free.
- `@pravnix/ai-agent-abstractions` — `CodingAgentCli` contract + `CodingAgentCliResolver`,
  same shape as `AiProvider`/`AiProviderResolver`.
- `@pravnix/ai-agent-support` — worktree lifecycle helpers, allowlist normalization,
  stream multiplexer, exit-code → `AiError` mapping, and the reusable contract test suite
  every concrete CLI package is held to.
- `@pravnix/ai-agent-fake` — deterministic for tests.
- `@pravnix/ai-agent-claude-code` — Claude Code CLI implementation.
- `@pravnix/ai-agent-codex` — OpenAI Codex CLI implementation.

The `CodingAgentCli` contract surfaces only what every CLI can produce: `exitCode`,
`stdout`, `stderr`, `durationMs`, `changedFiles[]` (derived from `git status --porcelain`
inside the worktree post-run), and a normalized `AiError`. Model pinning is an
`AgentRunRequest.modelOverride` field on every call, mirroring the chat side's
`AiRequestOptions.modelOverride` exactly.

What the platform owns at this layer:

- Spawning the CLI subprocess with correct per-implementation flags
- Normalizing allowlist input to each CLI's native flag shape
- Normalizing exit code, changed files, and errors to `AgentRunResult` / `AiError`
- Exactly one `AgentTelemetryEvent` per run, success or failure
- Timeout + kill (SIGTERM then SIGKILL) + env sanitization

What it still does not own:

- The agent's loop / state machine — product owns (`bhaskar-agent`'s dispatcher is not
  platform code)
- The prompt / system prompt / task text given to the CLI — product owns, per ADR 0001
- Which CLI to pick for which task — product owns (same as tier→model mapping on chat)
- CLI-specific tool-call events in their native shape — intentionally not exposed above
  the common contract; a product that needs that richness depends on the concrete package
  directly and accepts the lock-in
- Secret retrieval — reuse the existing `enc:v1:` / `akv:` provider pattern; not an AI
  concern

## Rejected alternatives

- **Build the agent loop in the platform.** The exact mistake ADR 0001 named as
  speculative. Loops are per-product business logic — bhaskar-agent's state machine
  differs from any Pravnya batch-ops loop, and both should.
- **Expose CLI-specific tool-call events in the common contract.** Leaks provider
  internals the same way exposing OpenAI's function-call shape in `AiProvider` would.
  Available via depending on the concrete package.
- **Build it only in bhaskar-agent, leave the platform alone.** Duplicates
  subprocess/sandbox/normalize code the moment a second product needs a CLI.
- **Ship without the fake CLI.** Same reason `ai-provider-fake` exists before any real
  provider: tests against the contract must not require a real binary or API key.

## Consequences

- Products pick a CLI per task via a resolver, identical to how they pick a chat provider.
- Adding a new CLI (Aider, Gemini CLI, Copilot CLI) is one package + passes the shared
  contract test suite.
- The platform's scope now includes subprocess management, which has inherent risks —
  zombie processes, env variable leakage, allowlist bypass, worktree leaks on crash.
  `@pravnix/ai-agent-support` is the one place these risks are centralized, tested, and
  fixed; no concrete CLI package re-implements them.
- Model pinning (`AgentRunRequest.modelOverride`) is a required field on day one, not a
  deferred addition — each CLI exposes a different default and product-level routing
  logic must be able to override per call.

## What does not change

[ADR 0001](0001-shared-ai-execution-platform.md)'s central rule — prompts, schemas, and
business validation never move into this platform — is unaffected. This ADR adds
execution-only primitives for a new transport (CLI subprocess), in the same spirit as
[ADR 0002](0002-ts-port-divergences.md) adding execution-only primitives for streaming
and multimodal. Who owns prompts does not move.
