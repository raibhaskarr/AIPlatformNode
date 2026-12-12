import type { CodingAgentCli } from "@pravnix/ai-agent-abstractions";
export type { CodingAgentCli, CodingAgentCliResolver } from "@pravnix/ai-agent-abstractions";
export type {
  AgentCapabilities,
  AgentChangedFile,
  AgentChangedFileStatus,
  AgentRunEvent,
  AgentRunRequest,
  AgentRunResult,
} from "@pravnix/ai-agent-core";

import { ClaudeCodeCli, type ClaudeCodeCliOptions } from "@pravnix/ai-agent-claude-code";
import { CodexCli, type CodexCliOptions } from "@pravnix/ai-agent-codex";
import { GeminiCli, type GeminiCliOptions } from "@pravnix/ai-agent-gemini-cli";
import { FakeCli, type FakeCliOptions } from "@pravnix/ai-agent-fake";

/** Also re-export the agent-support helpers so products can build/clean worktrees from the one entry point. */
export {
  createWorktree,
  getChangedFiles,
  mergeEnv,
  normalizeAllowlist,
  parseGitStatusPorcelain,
  pickUniqueWorktreePath,
  removeWorktree,
  spawnCli,
} from "@pravnix/ai-agent-support";

export function createFakeCli(options: FakeCliOptions = {}): CodingAgentCli {
  return new FakeCli(options);
}

export function createClaudeCodeCli(options: ClaudeCodeCliOptions = {}): CodingAgentCli {
  return new ClaudeCodeCli(options);
}

export function createCodexCli(options: CodexCliOptions = {}): CodingAgentCli {
  return new CodexCli(options);
}

export function createGeminiCli(options: GeminiCliOptions = {}): CodingAgentCli {
  return new GeminiCli(options);
}
