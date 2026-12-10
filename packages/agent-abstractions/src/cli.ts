import type { AgentCapabilities, AgentRunEvent, AgentRunRequest, AgentRunResult } from "@pravnix/ai-agent-core";

/**
 * A coding-agent CLI. Mirrors `AiProvider` on the chat side: a thin, lowest-common-denominator
 * contract plus identity + capability fields. CLI specifics (per-tool-event streaming, per-CLI
 * config) are intentionally not exposed above this contract — see ADR 0003.
 */
export interface CodingAgentCli {
  readonly name: string;
  readonly capabilities: AgentCapabilities;

  run(request: AgentRunRequest, signal?: AbortSignal): Promise<AgentRunResult>;

  /**
   * Optional: CLIs that support event streaming implement this. Yields `stdout`/`stderr` chunks
   * followed by exactly one `done` event with the full `AgentRunResult` (same shape as `run`'s
   * return value) when the subprocess exits.
   */
  runStream?(request: AgentRunRequest, signal?: AbortSignal): AsyncIterable<AgentRunEvent>;
}

export interface CodingAgentCliResolver {
  tryResolve(name: string): CodingAgentCli | undefined;
}
