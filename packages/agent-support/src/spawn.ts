import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";

export interface SpawnCliOptions {
  binary: string;
  args: string[];
  cwd: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Called with each stdout chunk as a decoded string. */
  onStdout?: (chunk: string) => void;
  /** Called with each stderr chunk as a decoded string. */
  onStderr?: (chunk: string) => void;
  /** Grace period between SIGTERM and SIGKILL when aborting/timing out. Default 5000ms. */
  killGraceMs?: number;
}

export interface SpawnCliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  /** True when the subprocess was terminated due to the caller's AbortSignal, before natural exit. */
  aborted: boolean;
  /** True when the subprocess was terminated due to timeoutMs expiring. */
  timedOut: boolean;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

/**
 * Centralized subprocess runner for coding-agent CLIs. Every concrete CLI package (`-claude-code`,
 * `-codex`, future `-aider`, `-gemini-cli`, ...) goes through this helper so the risks that come
 * with subprocess management — zombie processes, env variable leakage, missing abort propagation,
 * dropped output under backpressure — are centralized and tested in one place.
 *
 * Invariants:
 * - `exitCode` is -1 when the child was killed by signal with no natural exit (aborted/timedOut).
 * - On abort/timeout, SIGTERM is sent first; after `killGraceMs`, SIGKILL is sent. The returned
 *   promise resolves once the OS confirms the exit, not when SIGTERM is sent.
 * - If `signal.aborted` is true before spawn, the function rejects with `AbortError` without
 *   starting a subprocess.
 */
export async function spawnCli(options: SpawnCliOptions): Promise<SpawnCliResult> {
  const { binary, args, cwd, env, timeoutMs, signal, onStdout, onStderr, killGraceMs = 5000 } = options;

  if (signal?.aborted) throw abortError();

  return new Promise<SpawnCliResult>((resolve, reject) => {
    const startedAt = Date.now();
    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    let aborted = false;
    let timedOut = false;
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    let killTimer: NodeJS.Timeout | undefined;

    const spawnOptions: SpawnOptions = {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      // detached=true puts the child in its own process group so we can kill
      // all descendants (Bash subprocesses spawned by claude) with -pgid.
      detached: true,
    };

    let child: ChildProcess;
    try {
      child = spawn(binary, args, spawnOptions);
    } catch (err) {
      reject(err);
      return;
    }

    const killGroup = (sig: NodeJS.Signals) => {
      try {
        if (child.pid != null) process.kill(-child.pid, sig);
      } catch {
        // process group already gone — fall back to direct kill
        try { child.kill(sig); } catch { /* already dead */ }
      }
    };

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      if (signal) signal.removeEventListener("abort", onAbort);
    };

    const terminate = () => {
      killGroup("SIGTERM");
      killTimer = setTimeout(() => killGroup("SIGKILL"), killGraceMs);
    };

    const onAbort = () => {
      aborted = true;
      terminate();
    };

    if (signal) signal.addEventListener("abort", onAbort, { once: true });

    if (timeoutMs !== undefined && timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        terminate();
      }, timeoutMs);
    }

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");

    child.stdout?.on("data", (chunk: string) => {
      stdoutChunks.push(chunk);
      onStdout?.(chunk);
    });

    child.stderr?.on("data", (chunk: string) => {
      stderrChunks.push(chunk);
      onStderr?.(chunk);
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    });

    child.on("close", (code, killSignal) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        // `code` is null when the process exited due to a signal (SIGTERM/SIGKILL).
        exitCode: code ?? (killSignal ? -1 : 0),
        stdout: stdoutChunks.join(""),
        stderr: stderrChunks.join(""),
        durationMs: Date.now() - startedAt,
        aborted,
        timedOut,
      });
    });
  });
}
