/**
 * FNV-1a (32-bit) → used as the seed for a tiny mulberry32 PRNG that fills a vector of configured
 * dimensions. Pure, synchronous, deterministic: identical text produces an identical vector, every
 * time, cross-process. Not cryptographic. Not a real embedding — just a stable mapping for tests.
 */
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function fnv1a(text: string): number {
  let hash = FNV_OFFSET;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  // Force to unsigned 32-bit
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic text → unit-length vector. Values are in roughly `[-1, 1]` before normalization so
 * the shape is comparable to real embedding outputs; the result is L2-normalized, so cosine
 * similarity of two identical texts is exactly 1.
 */
export function textToVector(text: string, dimensions: number): number[] {
  const rng = mulberry32(fnv1a(text));
  const v = new Array<number>(dimensions);
  let sumSq = 0;
  for (let i = 0; i < dimensions; i += 1) {
    const x = rng() * 2 - 1;
    v[i] = x;
    sumSq += x * x;
  }
  const mag = Math.sqrt(sumSq);
  if (mag === 0) return v;
  for (let i = 0; i < dimensions; i += 1) v[i] /= mag;
  return v;
}
