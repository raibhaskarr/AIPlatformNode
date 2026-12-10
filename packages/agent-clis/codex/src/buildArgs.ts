import type { AgentRunRequest } from "@pravnix/ai-agent-core";
import { normalizeAllowlist } from "@pravnix/ai-agent-support";

/**
 * Sandbox mode for the Codex CLI. Maps `AgentRunRequest.allowedTools` presence/absence into the
 * CLI's own sandbox levels when `supportsAllowlist` is honored.
 */
export type CodexSandboxMode = "read-only" | "workspace-write" | "danger-full-access";

export interface BuildCodexArgsOptions {
  request: AgentRunRequest;
  defaultModel?: string;
  /** Sandbox fallback when no allowlist is provided. Default "workspace-write". */
  defaultSandbox?: CodexSandboxMode;
}

/**
 * Translate an `AgentRunRequest` into the `codex` binary's argv. Pure and exported for testability.
 *
 * Flag shape (OpenAI Codex CLI as of 2026):
 *   codex exec "<task>" [--model <model>] [--sandbox <mode>] [--config system_prompt=<text>]
 *
 * The CLI accepts repeated `--config key=value` options; we use that for system-prompt injection.
 * Model routing mirrors Claude Code: `request.modelOverride` wins, then `defaultModel`, then the
 * CLI's own default.
 *
 * Allowlist semantics: Codex doesn't expose a per-tool allowlist; it uses sandbox levels instead.
 * If `allowedTools` is provided we interpret it as "caller is being deliberate about restricted
 * execution" and pick `workspace-write`; otherwise the configured `defaultSandbox` applies. A
 * product that needs full-access must opt in via `defaultSandbox: "danger-full-access"`.
 */
export function buildCodexArgs(options: BuildCodexArgsOptions): string[] {
  const { request, defaultModel, defaultSandbox = "workspace-write" } = options;
  const args: string[] = ["exec", request.task];

  const model = request.modelOverride ?? defaultModel;
  if (model) args.push("--model", model);

  const allowedTools = normalizeAllowlist(request.allowedTools);
  const sandbox: CodexSandboxMode = allowedTools.length > 0 ? "workspace-write" : defaultSandbox;
  args.push("--sandbox", sandbox);

  if (request.systemPrompt) {
    args.push("--config", `system_prompt=${JSON.stringify(request.systemPrompt)}`);
  }

  return args;
}
