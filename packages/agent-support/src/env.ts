/**
 * Merge inherited process env with a caller-supplied overlay. Caller keys take precedence.
 * PATH and friends are always inherited so the subprocess can find the binary.
 * Pass `undefined` as a value to explicitly delete a key from the subprocess env
 * (e.g. strip ANTHROPIC_API_KEY so the CLI falls back to its own OAuth credentials).
 */
export function mergeEnv(overlay: Record<string, string | undefined> | undefined): NodeJS.ProcessEnv {
  if (!overlay || Object.keys(overlay).length === 0) return { ...process.env };
  const result: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(overlay)) {
    if (value === undefined) {
      delete result[key];
    } else {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Normalize an allowlist of tool names into a shape CLIs typically accept — a flat, deduped,
 * comma-free list. Concrete CLI packages wrap this with their own flag-building logic.
 */
export function normalizeAllowlist(tools: readonly string[] | undefined): string[] {
  if (!tools || tools.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tools) {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}
