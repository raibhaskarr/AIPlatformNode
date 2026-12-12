import type { AgentRunRequest } from "@pravnix/ai-agent-core";

/**
 * Approval policy for the Gemini CLI. Maps onto its trust/sandbox surface:
 *   - "auto"      → --yolo   (auto-approve all tool calls; needed for headless/server use)
 *   - "sandbox"   → --sandbox (restricted execution environment)
 *   - "default"   → neither flag; CLI prompts interactively — only useful in dev
 *
 * Products running the agent unattended should always pass "auto" or "sandbox".
 */
export type GeminiApprovalPolicy = "auto" | "sandbox" | "default";

export interface BuildGeminiArgsOptions {
  request: AgentRunRequest;
  defaultModel?: string;
  /**
   * Approval policy when `request.allowedTools` is absent.
   * Default "auto" so server-side runs are non-interactive.
   */
  defaultApproval?: GeminiApprovalPolicy;
}

/**
 * Translate an `AgentRunRequest` into the `gemini` binary's argv. Pure and exported for testability.
 *
 * Flag shape (Gemini CLI as of 2026):
 *   gemini -p "<task>" [--model <model>] [--yolo | --sandbox]
 *
 * `-p "<task>"` is the headless/non-interactive form — the CLI runs the task and exits.
 *
 * Allowlist semantics: Gemini CLI has no per-tool allowlist; it uses an approval policy instead.
 * When `allowedTools` is provided we interpret it as "caller wants restricted execution" and apply
 * `--sandbox`. When absent, `defaultApproval` applies (default "auto" for server use).
 *
 * System prompt: Gemini CLI has no `--append-system-prompt` equivalent flag; we prepend it to the
 * task as a leading instruction block, which is the documented workaround.
 *
 * Model routing: `request.modelOverride` wins, then `defaultModel`, then CLI default (gemini-2.5-pro).
 */
export function buildGeminiArgs(options: BuildGeminiArgsOptions): string[] {
  const { request, defaultModel, defaultApproval = "auto" } = options;

  const task = request.systemPrompt
    ? `[System instructions: ${request.systemPrompt}]\n\n${request.task}`
    : request.task;

  const args: string[] = ["-p", task];

  const model = request.modelOverride ?? defaultModel;
  if (model) args.push("--model", model);

  // Allowlist presence → caller is deliberate about restriction → sandbox.
  // No allowlist → use defaultApproval for unattended operation.
  const hasAllowlist = (request.allowedTools?.length ?? 0) > 0;
  const policy: GeminiApprovalPolicy = hasAllowlist ? "sandbox" : defaultApproval;
  if (policy === "auto") args.push("--yolo");
  else if (policy === "sandbox") args.push("--sandbox");

  return args;
}
