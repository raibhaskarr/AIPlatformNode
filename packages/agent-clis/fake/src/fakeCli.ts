import { createAiError } from "@pravnix/ai-core";
import type { CodingAgentCli } from "@pravnix/ai-agent-abstractions";
import type {
  AgentCapabilities,
  AgentChangedFile,
  AgentRunEvent,
  AgentRunRequest,
  AgentRunResult,
} from "@pravnix/ai-agent-core";

export interface FakeCliResponseContext {
  request: AgentRunRequest;
}

export interface FakeCliResponse {
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  changedFiles?: AgentChangedFile[];
  /** Simulated time the "subprocess" takes, respected by timeoutMs + AbortSignal. Default 0. */
  simulatedLatencyMs?: number;
}

export interface FakeCliOptions {
  name?: string;
  responseSelector?: (ctx: FakeCliResponseContext) => FakeCliResponse;
}

const DEFAULT_RESPONSE: FakeCliResponse = {
  stdout: "ok",
  stderr: "",
  exitCode: 0,
  changedFiles: [],
};

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

async function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      const onAbort = () => {
        clearTimeout(timer);
        reject(abortError());
      };
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

/**
 * Deterministic, no-subprocess CodingAgentCli. Same role as `FakeAiProvider` on the chat side —
 * drives the reusable contract test suite + product-side unit tests without touching a real CLI
 * binary. Interprets a few magic task strings so the contract suite can exercise failure paths:
 *
 *   task === "sleep-forever"  → simulatedLatencyMs = Infinity (relies on timeoutMs/abort to end)
 *   task === "exit-nonzero"   → exitCode = 1
 *
 * Products that want richer behavior pass a custom `responseSelector`.
 */
export class FakeCli implements CodingAgentCli {
  readonly name: string;
  readonly capabilities: AgentCapabilities = {
    supportsStreaming: true,
    supportsAllowlist: true,
    supportsModelOverride: true,
    supportsSystemPrompt: true,
  };
  private readonly responseSelector: (ctx: FakeCliResponseContext) => FakeCliResponse;

  constructor(options: FakeCliOptions = {}) {
    this.name = options.name ?? "fake-cli";
    this.responseSelector = options.responseSelector ?? defaultResponseSelector;
  }

  async run(request: AgentRunRequest, signal?: AbortSignal): Promise<AgentRunResult> {
    const startedAt = Date.now();
    if (signal?.aborted) {
      return this.cancelledResult(Date.now() - startedAt);
    }

    const response = { ...DEFAULT_RESPONSE, ...this.responseSelector({ request }) };
    const timeoutMs = request.timeoutMs;
    const sleepMs = response.simulatedLatencyMs ?? 0;
    const effectiveMs = timeoutMs !== undefined ? Math.min(sleepMs, timeoutMs) : sleepMs;

    try {
      await delay(effectiveMs, signal);
    } catch {
      return this.cancelledResult(Date.now() - startedAt);
    }

    const durationMs = Date.now() - startedAt;
    const timedOut = timeoutMs !== undefined && sleepMs > timeoutMs;

    if (timedOut) {
      return {
        success: false,
        exitCode: -1,
        stdout: response.stdout ?? "",
        stderr: response.stderr ?? "",
        durationMs,
        changedFiles: [],
        error: createAiError("Timeout", `${this.name} subprocess exceeded its timeout.`, true),
      };
    }

    const exitCode = response.exitCode ?? 0;
    const success = exitCode === 0;
    return {
      success,
      exitCode,
      stdout: response.stdout ?? "",
      stderr: response.stderr ?? "",
      durationMs,
      changedFiles: response.changedFiles ?? [],
      error: success
        ? undefined
        : createAiError("Unknown", `${this.name} exited with code ${exitCode}.`, false),
    };
  }

  async *runStream(request: AgentRunRequest, signal?: AbortSignal): AsyncIterable<AgentRunEvent> {
    const result = await this.run(request, signal);
    if (result.stdout) yield { kind: "stdout", data: result.stdout };
    if (result.stderr) yield { kind: "stderr", data: result.stderr };
    yield { kind: "done", result };
  }

  private cancelledResult(durationMs: number): AgentRunResult {
    return {
      success: false,
      exitCode: -1,
      stdout: "",
      stderr: "",
      durationMs,
      changedFiles: [],
      error: createAiError("Cancelled", `${this.name} subprocess was cancelled.`, false),
    };
  }
}

function defaultResponseSelector(ctx: FakeCliResponseContext): FakeCliResponse {
  const { task } = ctx.request;
  if (task === "sleep-forever") return { simulatedLatencyMs: 60_000, stdout: "sleeping..." };
  if (task === "exit-nonzero") return { exitCode: 1, stderr: "nope" };
  return DEFAULT_RESPONSE;
}

export function createFakeCli(options: FakeCliOptions = {}): FakeCli {
  return new FakeCli(options);
}
