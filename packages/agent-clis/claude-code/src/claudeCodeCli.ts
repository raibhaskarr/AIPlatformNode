import { AiProviderError, createAiError } from "@pravnix/ai-core";
import type { CodingAgentCli } from "@pravnix/ai-agent-abstractions";
import type { AgentCapabilities, AgentRunRequest, AgentRunResult } from "@pravnix/ai-agent-core";
import { getChangedFiles, mapExitToAiError, mergeEnv, spawnCli } from "@pravnix/ai-agent-support";
import { buildClaudeArgs } from "./buildArgs";

export interface ClaudeCodeCliOptions {
  /** Absolute path to the `claude` binary. Default: "claude" (resolved via PATH). */
  binaryPath?: string;
  /** Default model if `AgentRunRequest.modelOverride` isn't set. */
  defaultModel?: string;
  /** Default timeout if `AgentRunRequest.timeoutMs` isn't set. 10 minutes if omitted. */
  defaultTimeoutMs?: number;
  /** Name under which this CLI registers in a resolver; default "claude-code". */
  name?: string;
  /**
   * Env overlay merged under caller-provided env. ANTHROPIC_API_KEY typically comes from here.
   * Set a key to `undefined` to strip it from the subprocess env (e.g. to force OAuth login).
   */
  env?: Record<string, string | undefined>;
}

export class ClaudeCodeCli implements CodingAgentCli {
  readonly name: string;
  readonly capabilities: AgentCapabilities = {
    // Streaming could layer on top of `--output-format stream-json`; left as a future
    // enhancement. The common contract treats this CLI as non-streaming for now.
    supportsStreaming: false,
    supportsAllowlist: true,
    supportsModelOverride: true,
    supportsSystemPrompt: true,
  };
  private readonly binaryPath: string;
  private readonly defaultModel?: string;
  private readonly defaultTimeoutMs: number;
  private readonly env?: Record<string, string | undefined>;

  constructor(options: ClaudeCodeCliOptions = {}) {
    this.name = options.name ?? "claude-code";
    this.binaryPath = options.binaryPath ?? "claude";
    this.defaultModel = options.defaultModel;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 10 * 60 * 1000;
    this.env = options.env;
  }

  async run(request: AgentRunRequest, signal?: AbortSignal): Promise<AgentRunResult> {
    const args = buildClaudeArgs({ request, defaultModel: this.defaultModel });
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
        onStdout: request.onStdout,
        onStderr: request.onStderr,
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
      throw new AiProviderError(
        createAiError("Unknown", `${this.name} failed to spawn the Claude Code CLI.`, false)
      );
    }
  }
}

export function createClaudeCodeCli(options: ClaudeCodeCliOptions = {}): ClaudeCodeCli {
  return new ClaudeCodeCli(options);
}
