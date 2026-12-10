import assert from "node:assert/strict";
import { test } from "node:test";
import { mapExitToAiError } from "./errorMapping";

test("mapExitToAiError: clean exit → undefined", () => {
  const err = mapExitToAiError({ exitCode: 0, aborted: false, timedOut: false, providerName: "p" });
  assert.equal(err, undefined);
});

test("mapExitToAiError: timed out → Timeout", () => {
  const err = mapExitToAiError({ exitCode: -1, aborted: false, timedOut: true, providerName: "p" });
  assert.equal(err?.code, "Timeout");
  assert.equal(err?.retryable, true);
});

test("mapExitToAiError: aborted → Cancelled", () => {
  const err = mapExitToAiError({ exitCode: -1, aborted: true, timedOut: false, providerName: "p" });
  assert.equal(err?.code, "Cancelled");
});

test("mapExitToAiError: exit 124 → Timeout", () => {
  const err = mapExitToAiError({ exitCode: 124, aborted: false, timedOut: false, providerName: "p" });
  assert.equal(err?.code, "Timeout");
});

test("mapExitToAiError: exit 127 → InvalidConfiguration (binary not found)", () => {
  const err = mapExitToAiError({ exitCode: 127, aborted: false, timedOut: false, providerName: "p" });
  assert.equal(err?.code, "InvalidConfiguration");
});

test("mapExitToAiError: exit 126 → InvalidConfiguration (cannot execute)", () => {
  const err = mapExitToAiError({ exitCode: 126, aborted: false, timedOut: false, providerName: "p" });
  assert.equal(err?.code, "InvalidConfiguration");
});

test("mapExitToAiError: generic non-zero exit → Unknown", () => {
  const err = mapExitToAiError({ exitCode: 1, aborted: false, timedOut: false, providerName: "p" });
  assert.equal(err?.code, "Unknown");
});

test("mapExitToAiError: safeMessage never leaks stderr (opaque field)", () => {
  const err = mapExitToAiError({ exitCode: 1, aborted: false, timedOut: false, providerName: "p", stderrTail: "SENSITIVE" });
  assert.ok(!err?.safeMessage.includes("SENSITIVE"));
});
