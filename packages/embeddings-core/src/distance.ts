/**
 * Pure vector math, dep-free. Exported for product-side similarity scoring so products that already
 * have a vector in memory (e.g. just embedded a query) don't need to pull in a separate numerics
 * library for a one-line cosine comparison.
 */

function assertSameLength(a: number[], b: number[]): void {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}.`);
  }
}

export function dotProduct(a: number[], b: number[]): number {
  assertSameLength(a, b);
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    sum += a[i] * b[i];
  }
  return sum;
}

export function magnitude(v: number[]): number {
  let sum = 0;
  for (let i = 0; i < v.length; i += 1) {
    sum += v[i] * v[i];
  }
  return Math.sqrt(sum);
}

/**
 * Cosine similarity: 1 = identical direction, 0 = orthogonal, -1 = opposite. A zero-length vector
 * on either side returns 0 (defined behavior; avoids NaN propagating into product code that
 * sorts/filters results).
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  assertSameLength(a, b);
  const magA = magnitude(a);
  const magB = magnitude(b);
  if (magA === 0 || magB === 0) return 0;
  return dotProduct(a, b) / (magA * magB);
}

export function euclideanDistance(a: number[], b: number[]): number {
  assertSameLength(a, b);
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/**
 * Returns a unit-length copy. A zero vector is returned unchanged (consistent with
 * `cosineSimilarity`'s zero-handling — no NaN leaks into product code).
 */
export function normalize(v: number[]): number[] {
  const mag = magnitude(v);
  if (mag === 0) return v.slice();
  return v.map((x) => x / mag);
}
