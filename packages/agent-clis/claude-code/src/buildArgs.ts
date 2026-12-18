import type { AgentRunRequest } from "@pravnix/ai-agent-core";
import { normalizeAllowlist } from "@pravnix/ai-agent-support";

export interface BuildClaudeArgsOptions {
  request: AgentRunRequest;
  defaultModel?: string;
}

/**
 * Translate an `AgentRunRequest` into the `claude` binary's argv. Pure and exported for testability.
 * The actual subprocess invocation lives in `claudeCodeCli.ts`.
 *
 * Flag shape (Claude Code CLI as of 2026):
 *   claude -p "<task>" --output-format json [--model <model>] [--allowed-tools <csv>] [--append-system-prompt <text>]
 *
 * `-p "<task>"` is the headless/print form — the CLI runs the task and exits rather than entering
 * an interactive session. `--output-format json` gives us a structured final message to parse;
 * subprocess stdout is still captured as the raw full output.
 *
 * Model routing: `request.modelOverride` wins; otherwise `defaultModel` if provided; otherwise
 * `--model` is omitted and the CLI's own default applies.
 */
export function buildClaudeArgs(options: BuildClaudeArgsOptions): string[] {
  const { request, defaultModel } = options;
  // stream-json requires --verbose when used with -p (headless/print mode).
  // Default: acceptEdits (auto-approves file writes only). UI can override with bypassPermissions
  // for tasks that need to run Bash sub-commands like gh, npm test, git push, etc.
  const permissionMode = request.permissionMode ?? "acceptEdits";
  const args: string[] = ["-p", request.task, "--output-format", "stream-json", "--verbose", "--permission-mode", permissionMode];

  const model = request.modelOverride ?? defaultModel;
  if (model) args.push("--model", model);

  const allowedTools = normalizeAllowlist(request.allowedTools);
  if (allowedTools.length > 0) {
    // Claude Code accepts `--allowed-tools` as a comma-separated list.
    args.push("--allowed-tools", allowedTools.join(","));
  }

  if (request.systemPrompt) {
    args.push("--append-system-prompt", request.systemPrompt);
  }

  return args;
}
