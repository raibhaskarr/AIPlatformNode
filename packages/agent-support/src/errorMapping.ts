import { createAiError, type AiError } from "@pravnix/ai-core";

/**
 * Map a subprocess exit code + whether-it-timed-out into a normalized `AiError`. Reused by every
 * concrete CodingAgentCli so an orchestrator inspecting `result.error.code` sees the same set of
 * codes it sees for chat failures.
 *
 * Exit-code conventions used here:
 *   0        → success (no AiError produced)
 *   124      → common convention for timeout on many Unix tools; mapped to Timeout.
 *   127      → "command not found"; mapped to InvalidConfiguration (wrong binary path).
 *   126      → "cannot execute"; mapped to InvalidConfiguration.
 *   anything → Unknown.
 *
 * Signal-caused exits (`exitCode === -1`) are classified via the aborted/timedOut flags the spawn
 * helper surfaces, not the exit code itself.
 */
export function mapExitToAiError(options: {
  exitCode: number;
  aborted: boolean;
  timedOut: boolean;
  providerName: string;
  stderrTail?: string;
}): AiError | undefined {
  const { exitCode, aborted, timedOut, providerName } = options;

  if (exitCode === 0 && !aborted && !timedOut) return undefined;

  if (timedOut) {
    return createAiError("Timeout", `${providerName} subprocess exceeded its timeout.`, true);
  }
  if (aborted) {
    // Returned as a result rather than a thrown AbortError only when the caller specifically opted
    // in to that semantics (e.g. for streaming consumers); the default path throws the exception.
    return createAiError("Cancelled", `${providerName} subprocess was cancelled.`, false);
  }
  if (exitCode === 124) {
    return createAiError("Timeout", `${providerName} subprocess reported timeout (exit 124).`, true);
  }
  if (exitCode === 127 || exitCode === 126) {
    return createAiError(
      "InvalidConfiguration",
      `${providerName} binary could not be executed (exit ${exitCode}). Check that the CLI is installed and on PATH.`,
      false
    );
  }
  return createAiError("Unknown", `${providerName} subprocess exited with code ${exitCode}.`, false);
}
