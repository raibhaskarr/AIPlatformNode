import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeEnv, normalizeAllowlist } from "./env";

test("mergeEnv: returns clone of process.env when overlay is undefined", () => {
  const e = mergeEnv(undefined);
  assert.notEqual(e, process.env);
  assert.equal(e.PATH, process.env.PATH);
});

test("mergeEnv: overlay keys override process.env keys", () => {
  const e = mergeEnv({ PATH: "/custom/path" });
  assert.equal(e.PATH, "/custom/path");
});

test("mergeEnv: inherited keys not in overlay are preserved", () => {
  const e = mergeEnv({ CUSTOM: "x" });
  assert.equal(e.PATH, process.env.PATH);
  assert.equal(e.CUSTOM, "x");
});

test("normalizeAllowlist: empty → empty", () => {
  assert.deepEqual(normalizeAllowlist(undefined), []);
  assert.deepEqual(normalizeAllowlist([]), []);
});

test("normalizeAllowlist: trims and dedupes, preserves order", () => {
  assert.deepEqual(normalizeAllowlist([" git ", "npm", "git", "oxfmt"]), ["git", "npm", "oxfmt"]);
});

test("normalizeAllowlist: drops empty strings", () => {
  assert.deepEqual(normalizeAllowlist(["git", "", "  ", "npm"]), ["git", "npm"]);
});
