import assert from "node:assert/strict";
import { test } from "node:test";
import { parseGitStatusPorcelain } from "./gitStatus";

test("parseGitStatusPorcelain: empty input → empty result", () => {
  assert.deepEqual(parseGitStatusPorcelain(""), []);
});

test("parseGitStatusPorcelain: modified file (unstaged)", () => {
  const result = parseGitStatusPorcelain(" M src/foo.ts");
  assert.deepEqual(result, [{ path: "src/foo.ts", status: "modified" }]);
});

test("parseGitStatusPorcelain: modified file (staged)", () => {
  const result = parseGitStatusPorcelain("M  src/foo.ts");
  assert.deepEqual(result, [{ path: "src/foo.ts", status: "modified" }]);
});

test("parseGitStatusPorcelain: added file", () => {
  const result = parseGitStatusPorcelain("A  src/new.ts");
  assert.deepEqual(result, [{ path: "src/new.ts", status: "added" }]);
});

test("parseGitStatusPorcelain: deleted file", () => {
  const result = parseGitStatusPorcelain(" D src/gone.ts");
  assert.deepEqual(result, [{ path: "src/gone.ts", status: "deleted" }]);
});

test("parseGitStatusPorcelain: untracked file", () => {
  const result = parseGitStatusPorcelain("?? new.md");
  assert.deepEqual(result, [{ path: "new.md", status: "untracked" }]);
});

test("parseGitStatusPorcelain: renamed file captures both paths", () => {
  const result = parseGitStatusPorcelain("R  old.ts -> new.ts");
  assert.deepEqual(result, [{ path: "new.ts", oldPath: "old.ts", status: "renamed" }]);
});

test("parseGitStatusPorcelain: multiple files", () => {
  const input = [" M a.ts", "A  b.ts", "?? c.ts"].join("\n");
  const result = parseGitStatusPorcelain(input);
  assert.equal(result.length, 3);
  assert.equal(result[0].status, "modified");
  assert.equal(result[1].status, "added");
  assert.equal(result[2].status, "untracked");
});

test("parseGitStatusPorcelain: ignores short/empty lines", () => {
  const input = [" M foo.ts", "", "x"].join("\n");
  const result = parseGitStatusPorcelain(input);
  assert.equal(result.length, 1);
});

test("parseGitStatusPorcelain: unknown status codes map to 'unknown'", () => {
  const result = parseGitStatusPorcelain("XY foo.ts");
  assert.deepEqual(result, [{ path: "foo.ts", status: "unknown" }]);
});
