import path from "node:path";
import fs from "node:fs/promises";
import { spawnCli } from "./spawn";

export interface CreateWorktreeOptions {
  /** Path to an existing git repo (its .git lives here). */
  repoPath: string;
  /** Absolute path where the new worktree should live. Parent dir must exist. */
  worktreePath: string;
  /** Branch to check out. If not provided, HEAD is used. */
  branch?: string;
  /** If `branch` doesn't exist, create it from this base ref. Default: current HEAD. */
  createFromRef?: string;
}

/**
 * Create a git worktree at `worktreePath`, checked out to `branch` if provided. Idempotent only
 * in the sense that a pre-existing worktree at that path causes `git worktree add` to fail — the
 * caller is expected to pick a fresh, unique path per task (typical pattern:
 * `/workspaces/${repo}-${ticketId}-${timestamp}`).
 *
 * Offered, not required: a product can create its own worktree however it likes and just pass
 * `worktreePath` to the CLI directly. This helper exists for the common case.
 */
export async function createWorktree(options: CreateWorktreeOptions): Promise<void> {
  const { repoPath, worktreePath, branch, createFromRef } = options;
  const args: string[] = ["worktree", "add"];
  if (branch) args.push("-b", branch);
  args.push(worktreePath);
  if (createFromRef) args.push(createFromRef);

  const result = await spawnCli({
    binary: "git",
    args,
    cwd: repoPath,
    timeoutMs: 30_000,
  });
  if (result.exitCode !== 0) {
    throw new Error(
      `@pravnix/ai-agent-support: \`git worktree add\` failed (exit ${result.exitCode}). stderr:\n${result.stderr.slice(0, 2000)}`
    );
  }
}

export interface RemoveWorktreeOptions {
  repoPath: string;
  worktreePath: string;
  /** Also delete the branch the worktree was on, if applicable. Default false (safer). */
  deleteBranch?: string;
  /** Pass `--force` to `git worktree remove`. Default true — tasks commonly leave dirty state. */
  force?: boolean;
}

/**
 * Remove a git worktree. Best-effort filesystem cleanup if the git command fails — the worktree
 * directory and its contents are removed either way.
 */
export async function removeWorktree(options: RemoveWorktreeOptions): Promise<void> {
  const { repoPath, worktreePath, deleteBranch, force = true } = options;
  const args: string[] = ["worktree", "remove"];
  if (force) args.push("--force");
  args.push(worktreePath);

  const result = await spawnCli({
    binary: "git",
    args,
    cwd: repoPath,
    timeoutMs: 30_000,
  });

  if (result.exitCode !== 0) {
    // Fallback: delete the directory from the filesystem directly.
    try {
      await fs.rm(worktreePath, { recursive: true, force: true });
    } catch {
      // Swallow — we don't want cleanup failure to mask the original task result.
    }
    // Also tell git to prune its internal state.
    await spawnCli({
      binary: "git",
      args: ["worktree", "prune"],
      cwd: repoPath,
      timeoutMs: 10_000,
    }).catch(() => undefined);
  }

  if (deleteBranch) {
    await spawnCli({
      binary: "git",
      args: ["branch", "-D", deleteBranch],
      cwd: repoPath,
      timeoutMs: 10_000,
    }).catch(() => undefined);
  }
}

/** Convenience: pick a unique worktree path under `baseDir` for `name`. Does not create it. */
export function pickUniqueWorktreePath(baseDir: string, name: string): string {
  const stamp = Date.now();
  const safe = name.replace(/[^A-Za-z0-9._-]+/g, "-");
  return path.join(baseDir, `${safe}-${stamp}`);
}
