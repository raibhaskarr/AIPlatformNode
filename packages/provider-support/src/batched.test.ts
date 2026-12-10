import assert from "node:assert/strict";
import { test } from "node:test";
import { chunkIntoBatches, runBatchedSequential } from "./batched";

test("chunkIntoBatches: splits into equal-sized batches", () => {
  assert.deepEqual(chunkIntoBatches([1, 2, 3, 4], 2), [
    [1, 2],
    [3, 4],
  ]);
});

test("chunkIntoBatches: last batch is short", () => {
  assert.deepEqual(chunkIntoBatches([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test("chunkIntoBatches: fits in a single batch", () => {
  assert.deepEqual(chunkIntoBatches([1, 2, 3], 10), [[1, 2, 3]]);
});

test("chunkIntoBatches: empty input → empty output", () => {
  assert.deepEqual(chunkIntoBatches([], 5), []);
});

test("chunkIntoBatches: rejects maxBatchSize <= 0", () => {
  assert.throws(() => chunkIntoBatches([1], 0));
  assert.throws(() => chunkIntoBatches([1], -1));
});

test("runBatchedSequential: concatenates results in input order", async () => {
  const observed: number[][] = [];
  const result = await runBatchedSequential([1, 2, 3, 4, 5], 2, async (batch) => {
    observed.push(batch);
    return batch.map((n) => n * 10);
  });
  assert.deepEqual(result, [10, 20, 30, 40, 50]);
  assert.deepEqual(observed, [[1, 2], [3, 4], [5]]);
});

test("runBatchedSequential: fails fast on sub-batch error", async () => {
  await assert.rejects(() =>
    runBatchedSequential([1, 2, 3, 4], 2, async (batch, i) => {
      if (i === 1) throw new Error("boom");
      return batch;
    })
  );
});

test("runBatchedSequential: throws if provider breaks 1:1 ordering", async () => {
  await assert.rejects(() => runBatchedSequential([1, 2, 3], 2, async () => [99]));
});

test("runBatchedSequential: empty input → empty output, no operation call", async () => {
  let called = false;
  const result = await runBatchedSequential([], 5, async () => {
    called = true;
    return [];
  });
  assert.deepEqual(result, []);
  assert.equal(called, false);
});
