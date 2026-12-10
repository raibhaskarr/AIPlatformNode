import type { AgentChangedFile, AgentChangedFileStatus } from "@pravnix/ai-agent-core";
import { spawnCli } from "./spawn";

/**
 * Parse `git status --porcelain` output into AgentChangedFile[]. The format is two status
 * characters, a space, then the path (with ` -> ` separating old/new for renames).
 *
 * We take the MORE-ACTIVE of the staged (col 0) and unstaged (col 1) columns — i.e. if either
 * column reports a change, it's reported. Untracked files (??) map to `"untracked"`.
 *
 * This function is pure and exported for testability; the thin wrapper `getChangedFiles(cwd)`
 * below shells out to git and parses the result.
 */
export function parseGitStatusPorcelain(output: string): AgentChangedFile[] {
  const result: AgentChangedFile[] = [];
  if (!output) return result;

  for (const line of output.split("\n")) {
    if (line.length < 3) continue;
    const staged = line[0];
    const unstaged = line[1];
    const rest = line.slice(3);

    let status: AgentChangedFileStatus;
    if (staged === "?" && unstaged === "?") {
      status = "untracked";
    } else if (staged === "R" || unstaged === "R") {
      status = "renamed";
    } else if (staged === "A" || unstaged === "A") {
      status = "added";
    } else if (staged === "D" || unstaged === "D") {
      status = "deleted";
    } else if (staged === "M" || unstaged === "M") {
      status = "modified";
    } else {
      status = "unknown";
    }

    if (status === "renamed" && rest.includes(" -> ")) {
      const [oldPath, newPath] = rest.split(" -> ");
      result.push({ path: newPath, oldPath, status });
    } else {
      result.push({ path: rest, status });
    }
  }

  return result;
}

/** Shell out to `git status --porcelain` in `cwd` and parse the result. Never throws on non-git dirs — returns []. */
export async function getChangedFiles(cwd: string): Promise<AgentChangedFile[]> {
  try {
    const result = await spawnCli({
      binary: "git",
      args: ["status", "--porcelain"],
      cwd,
      timeoutMs: 10_000,
    });
    if (result.exitCode !== 0) return [];
    return parseGitStatusPorcelain(result.stdout);
  } catch {
    return [];
  }
}
