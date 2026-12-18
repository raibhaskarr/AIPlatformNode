import type { AiError, AiExecutionContext } from "@pravnix/ai-core";

/**
 * Per-run request options for a coding-agent CLI. Mirrors `AiRequestOptions.modelOverride` on the
 * chat side for consistency (ADR 0003 explicitly requires parity there).
 */
export interface AgentRunRequest {
  /** The prompt / task the CLI is asked to perform. Free-text, product-owned. */
  task: string;
  /** Required. The CLI runs with `cwd` set here. Products are responsible for provisioning. */
  worktreePath: string;
  /**
   * Optional system prompt. Each CLI maps this to its own flag (`--system`, `--append-system`, ...).
   * CLIs that don't support system prompts ignore this field without failing.
   */
  systemPrompt?: string;
  /**
   * Opaque tool-allowlist. Each CLI maps this to its own flag shape (Claude Code's
   * `--allowed-tools`, Codex's sandbox config, ...). Absent = CLI's default policy.
   */
  allowedTools?: string[];
  /** Merged with the CLI's inherited env. Caller-supplied keys take precedence. */
  env?: Record<string, string>;
  /** If exceeded, the subprocess is terminated (SIGTERM → SIGKILL grace) and run fails with Timeout. */
  timeoutMs?: number;
  /** Called with each stdout chunk as it arrives (before the run completes). Use for live progress. */
  onStdout?: (chunk: string) => void;
  /** Called with each stderr chunk as it arrives. */
  onStderr?: (chunk: string) => void;
  /**
   * Claude Code --permission-mode value. Defaults to "bypassPermissions" so headless runs
   * never stall waiting for interactive approval. Set to "acceptEdits" to restrict to
   * file-write approvals only (no Bash sub-command bypass).
   */
  permissionMode?: string;
  /** Raw, provider-specific model name. Mirrors chat's `AiRequestOptions.modelOverride`. */
  modelOverride?: string;
  context?: AiExecutionContext;
}

export type AgentChangedFileStatus = "added" | "modified" | "deleted" | "renamed" | "untracked" | "unknown";

/** One file changed during an agent run, derived from `git status --porcelain` in the worktree. */
export interface AgentChangedFile {
  /** Path relative to `worktreePath`. For a rename, this is the new path. */
  path: string;
  status: AgentChangedFileStatus;
  /** Set only when `status === "renamed"`; the pre-rename path. */
  oldPath?: string;
}

/**
 * Terminal result of an agent run. `success` is a convenience: equivalent to
 * `exitCode === 0 && error === undefined`. `error` is normalized to the same `AiError` the chat
 * side uses so a product's facade can reason uniformly about chat and agent failures.
 */
export interface AgentRunResult {
  success: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  changedFiles: AgentChangedFile[];
  error?: AiError;
}

/**
 * Streaming event yielded by `runStream`. Deliberately narrow — only raw output chunks and a
 * terminal done event. CLI-specific structured tool-call events are NOT normalized here (per ADR
 * 0003); a product that needs that richness depends on the concrete package directly and accepts
 * the lock-in.
 */
export type AgentRunEvent =
  | { kind: "stdout"; data: string }
  | { kind: "stderr"; data: string }
  | { kind: "done"; result: AgentRunResult };

/**
 * What a CLI is willing to do. Products that need a specific capability can inspect this before
 * routing a task to a CLI that doesn't support it (vs discovering it at call time).
 */
export interface AgentCapabilities {
  /** Whether `runStream` is implemented. */
  supportsStreaming: boolean;
  /** Whether `allowedTools` is honored (vs silently ignored). */
  supportsAllowlist: boolean;
  /** Whether `modelOverride` is honored. */
  supportsModelOverride: boolean;
  /** Whether `systemPrompt` is honored. */
  supportsSystemPrompt: boolean;
}
