import assert from "node:assert/strict";
import { test } from "node:test";
import { cosineSimilarity, dotProduct, euclideanDistance, magnitude, normalize } from "./distance";

test("dotProduct: basic", () => {
  assert.equal(dotProduct([1, 2, 3], [4, 5, 6]), 32);
});

test("dotProduct: throws on length mismatch", () => {
  assert.throws(() => dotProduct([1, 2], [1, 2, 3]));
});

test("magnitude: 3-4-5 triangle", () => {
  assert.equal(magnitude([3, 4]), 5);
});

test("magnitude: zero vector", () => {
  assert.equal(magnitude([0, 0, 0]), 0);
});

test("cosineSimilarity: identical vectors = 1", () => {
  assert.equal(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1);
});

test("cosineSimilarity: opposite vectors = -1", () => {
  assert.equal(cosineSimilarity([1, 2, 3], [-1, -2, -3]), -1);
});

test("cosineSimilarity: orthogonal vectors = 0", () => {
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test("cosineSimilarity: zero vector returns 0, not NaN", () => {
  assert.equal(cosineSimilarity([0, 0, 0], [1, 2, 3]), 0);
  assert.equal(cosineSimilarity([1, 2, 3], [0, 0, 0]), 0);
});

test("cosineSimilarity: throws on length mismatch", () => {
  assert.throws(() => cosineSimilarity([1, 2], [1, 2, 3]));
});

test("euclideanDistance: basic", () => {
  assert.equal(euclideanDistance([0, 0], [3, 4]), 5);
});

test("euclideanDistance: identical vectors = 0", () => {
  assert.equal(euclideanDistance([1, 2, 3], [1, 2, 3]), 0);
});

test("euclideanDistance: throws on length mismatch", () => {
  assert.throws(() => euclideanDistance([1, 2], [1, 2, 3]));
});

test("normalize: produces unit-length vector", () => {
  const n = normalize([3, 4]);
  assert.ok(Math.abs(magnitude(n) - 1) < 1e-10);
});

test("normalize: zero vector unchanged, not NaN", () => {
  assert.deepEqual(normalize([0, 0, 0]), [0, 0, 0]);
});

test("normalize: returns a copy, not a reference", () => {
  const original = [3, 4];
  const n = normalize(original);
  assert.notEqual(n, original);
});
