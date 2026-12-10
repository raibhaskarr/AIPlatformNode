import assert from "node:assert/strict";
import os from "node:os";
import { test } from "node:test";
import { spawnCli } from "./spawn";

// These tests shell out to `node` itself (guaranteed present since this runs under node).
// They exercise the spawn helper end-to-end without depending on any coding-agent CLI binary.

test("spawnCli: captures stdout + exitCode of a clean exit", async () => {
  const result = await spawnCli({
    binary: process.execPath,
    args: ["-e", "process.stdout.write('hello'); process.exit(0)"],
    cwd: os.tmpdir(),
  });
  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout, "hello");
  assert.equal(result.aborted, false);
  assert.equal(result.timedOut, false);
});

test("spawnCli: captures stderr + non-zero exitCode", async () => {
  const result = await spawnCli({
    binary: process.execPath,
    args: ["-e", "process.stderr.write('err'); process.exit(2)"],
    cwd: os.tmpdir(),
  });
  assert.equal(result.exitCode, 2);
  assert.equal(result.stderr, "err");
});

test("spawnCli: invokes onStdout callback with chunks", async () => {
  const chunks: string[] = [];
  await spawnCli({
    binary: process.execPath,
    args: ["-e", "process.stdout.write('ab')"],
    cwd: os.tmpdir(),
    onStdout: (c) => chunks.push(c),
  });
  assert.ok(chunks.join("").includes("ab"));
});

test("spawnCli: timeoutMs terminates a long-running subprocess", async () => {
  const start = Date.now();
  const result = await spawnCli({
    binary: process.execPath,
    args: ["-e", "setTimeout(() => {}, 10000)"],
    cwd: os.tmpdir(),
    timeoutMs: 200,
    killGraceMs: 100,
  });
  const elapsed = Date.now() - start;
  assert.equal(result.timedOut, true);
  assert.ok(elapsed < 5000, `expected prompt termination, took ${elapsed}ms`);
});

test("spawnCli: AbortSignal before spawn rejects with AbortError", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () =>
      spawnCli({
        binary: process.execPath,
        args: ["-e", "0"],
        cwd: os.tmpdir(),
        signal: controller.signal,
      }),
    /AbortError|aborted/i
  );
});

test("spawnCli: AbortSignal mid-flight terminates the subprocess", async () => {
  const controller = new AbortController();
  const p = spawnCli({
    binary: process.execPath,
    args: ["-e", "setTimeout(() => {}, 10000)"],
    cwd: os.tmpdir(),
    signal: controller.signal,
    killGraceMs: 100,
  });
  setTimeout(() => controller.abort(), 100);
  const result = await p;
  assert.equal(result.aborted, true);
});
