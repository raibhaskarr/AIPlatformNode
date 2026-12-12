import { AiProviderError, createAiError } from "@pravnix/ai-core";
import type { CodingAgentCli } from "@pravnix/ai-agent-abstractions";
import type { AgentCapabilities, AgentRunRequest, AgentRunResult } from "@pravnix/ai-agent-core";
import { getChangedFiles, mapExitToAiError, mergeEnv, spawnCli } from "@pravnix/ai-agent-support";
import { buildGeminiArgs, type GeminiApprovalPolicy } from "./buildArgs";

export interface GeminiCliOptions {
  /** Absolute path to the `gemini` binary. Default: "gemini" (resolved via PATH). */
  binaryPath?: string;
  /** Default model if `AgentRunRequest.modelOverride` isn't set. e.g. "gemini-2.5-pro". */
  defaultModel?: string;
  /** Default timeout if `AgentRunRequest.timeoutMs` isn't set. 10 minutes if omitted. */
  defaultTimeoutMs?: number;
  /** Name under which this CLI registers in a resolver; default "gemini-cli". */
  name?: string;
  /**
   * Approval policy when no allowedTools are specified. Default "auto" (--yolo) for server use.
   * Set to "sandbox" for a more restricted default.
   */
  defaultApproval?: GeminiApprovalPolicy;
  /** Env overlay merged under caller-provided env. GEMINI_API_KEY typically comes from here. */
  env?: Record<string, string>;
}

export class GeminiCli implements CodingAgentCli {
  readonly name: string;
  readonly capabilities: AgentCapabilities = {
    supportsStreaming: false,
    // Gemini CLI has no per-tool allowlist; allowedTools presence maps to --sandbox policy.
    supportsAllowlist: false,
    supportsModelOverride: true,
    // System prompt is prepended to the task rather than via a dedicated flag.
    supportsSystemPrompt: true,
  };
  private readonly binaryPath: string;
  private readonly defaultModel?: string;
  private readonly defaultTimeoutMs: number;
  private readonly defaultApproval: GeminiApprovalPolicy;
  private readonly env?: Record<string, string>;

  constructor(options: GeminiCliOptions = {}) {
    this.name = options.name ?? "gemini-cli";
    this.binaryPath = options.binaryPath ?? "gemini";
    this.defaultModel = options.defaultModel;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 10 * 60 * 1000;
    this.defaultApproval = options.defaultApproval ?? "auto";
    this.env = options.env;
  }

  async run(request: AgentRunRequest, signal?: AbortSignal): Promise<AgentRunResult> {
    const args = buildGeminiArgs({
      request,
      defaultModel: this.defaultModel,
      defaultApproval: this.defaultApproval,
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
      throw new AiProviderError(
        createAiError("Unknown", `${this.name} failed to spawn the Gemini CLI.`, false)
      );
    }
  }
}

export function createGeminiCli(options: GeminiCliOptions = {}): GeminiCli {
  return new GeminiCli(options);
}
