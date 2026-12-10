import { AiProviderError, createAiError } from "@pravnix/ai-core";
import type { CodingAgentCli } from "@pravnix/ai-agent-abstractions";
import type { AgentCapabilities, AgentRunRequest, AgentRunResult } from "@pravnix/ai-agent-core";
import { getChangedFiles, mapExitToAiError, mergeEnv, spawnCli } from "@pravnix/ai-agent-support";
import { buildCodexArgs, type CodexSandboxMode } from "./buildArgs";

export interface CodexCliOptions {
  /** Absolute path to the `codex` binary. Default: "codex" (resolved via PATH). */
  binaryPath?: string;
  /** Default model if `AgentRunRequest.modelOverride` isn't set. */
  defaultModel?: string;
  /** Sandbox fallback when the request has no allowedTools. Default "workspace-write". */
  defaultSandbox?: CodexSandboxMode;
  /** Default timeout if `AgentRunRequest.timeoutMs` isn't set. 10 minutes if omitted. */
  defaultTimeoutMs?: number;
  /** Name under which this CLI registers in a resolver; default "codex". */
  name?: string;
  /** Env overlay. OPENAI_API_KEY typically comes from here. */
  env?: Record<string, string>;
}

export class CodexCli implements CodingAgentCli {
  readonly name: string;
  readonly capabilities: AgentCapabilities = {
    supportsStreaming: false,
    // Codex doesn't honor a per-tool allowlist; see buildArgs.ts for the mapping to sandbox mode.
    // We still set `supportsAllowlist: true` because providing the list is honored (routes to the
    // tighter sandbox); the semantics differ from Claude Code.
    supportsAllowlist: true,
    supportsModelOverride: true,
    supportsSystemPrompt: true,
  };
  private readonly binaryPath: string;
  private readonly defaultModel?: string;
  private readonly defaultSandbox: CodexSandboxMode;
  private readonly defaultTimeoutMs: number;
  private readonly env?: Record<string, string>;

  constructor(options: CodexCliOptions = {}) {
    this.name = options.name ?? "codex";
    this.binaryPath = options.binaryPath ?? "codex";
    this.defaultModel = options.defaultModel;
    this.defaultSandbox = options.defaultSandbox ?? "workspace-write";
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 10 * 60 * 1000;
    this.env = options.env;
  }

  async run(request: AgentRunRequest, signal?: AbortSignal): Promise<AgentRunResult> {
    const args = buildCodexArgs({
      request,
      defaultModel: this.defaultModel,
      defaultSandbox: this.defaultSandbox,
    });
    const env = mergeEnv({ ...(this.env ?? {}), ...(request.env ?? {}) });
    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;

    try {
      const spawn = await spawnCli({
        binary: this.binaryPath,
        args,
        cwd: request.worktreePath,
        env,
        timeoutMs,
        signal,
      });

      const changedFiles = await getChangedFiles(request.worktreePath);
      const error = mapExitToAiError({
        exitCode: spawn.exitCode,
        aborted: spawn.aborted,
        timedOut: spawn.timedOut,
        providerName: this.name,
      });

      return {
        success: spawn.exitCode === 0 && !spawn.aborted && !spawn.timedOut,
        exitCode: spawn.exitCode,
        stdout: spawn.stdout,
        stderr: spawn.stderr,
        durationMs: spawn.durationMs,
        changedFiles,
        error,
      };
    } catch (err) {
      if ((err as Error)?.name === "AbortError") throw err;
      throw new AiProviderError(createAiError("Unknown", `${this.name} failed to spawn the Codex CLI.`, false));
    }
  }
}

export function createCodexCli(options: CodexCliOptions = {}): CodexCli {
  return new CodexCli(options);
}
