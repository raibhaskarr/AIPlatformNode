/**
 * Split an array into fixed-size batches. Pure, deterministic, no concurrency.
 *
 * Used by embedding providers to split large inputs into per-call sub-batches sized to each
 * provider's own upstream limit (OpenAI 100, Voyage 128, etc.). Order-preserving: `flat()` of the
 * output is deep-equal to the input.
 */
export function chunkIntoBatches<T>(items: readonly T[], maxBatchSize: number): T[][] {
  if (maxBatchSize <= 0) {
    throw new Error(`chunkIntoBatches: maxBatchSize must be positive, got ${maxBatchSize}.`);
  }
  if (items.length === 0) return [];
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += maxBatchSize) {
    batches.push(items.slice(i, i + maxBatchSize));
  }
  return batches;
}

/**
 * Apply an async operation to each sub-batch sequentially and concatenate the results in request
 * order. Sequential (not parallel) by design: embedding providers rate-limit aggressively, and
 * concurrent fan-out would trigger 429s on even modest input sizes. If a product has validated
 * concurrency against a specific provider's quota, it can ignore this helper and call the
 * underlying batching directly.
 *
 * Fail-fast: any sub-batch error propagates immediately; partial results are discarded. This is
 * the "fail-whole-call" semantics documented in the Sprint 1 spec; add a partial-success variant
 * later only when a product has a concrete need.
 */
export async function runBatchedSequential<TIn, TOut>(
  items: readonly TIn[],
  maxBatchSize: number,
  operation: (batch: TIn[], batchIndex: number) => Promise<TOut[]>
): Promise<TOut[]> {
  const batches = chunkIntoBatches(items, maxBatchSize);
  const results: TOut[] = [];
  for (let i = 0; i < batches.length; i += 1) {
    const batchResults = await operation(batches[i], i);
    if (batchResults.length !== batches[i].length) {
      throw new Error(
        `Batch ${i} returned ${batchResults.length} results for ${batches[i].length} inputs — provider broke the 1:1 ordering contract.`
      );
    }
    for (const r of batchResults) results.push(r);
  }
  return results;
}
